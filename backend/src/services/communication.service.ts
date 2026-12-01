import { attachmentUrl } from "../routes/message-images.routes.js";
import { storeImage } from "../database/images.js";
import type { FastifyRequest } from "fastify";
import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { db, rawDb } from "../database/pool.js";
import { createNotifications } from "./notification.service.js";
import { publishToUsers } from "./realtime.service.js";
import { runCustomerAgent, synthesizeCustomerReply } from "./ai-agent.service.js";

type Auth = FastifyRequest["auth"];
const forbidden = () =>
  Object.assign(new Error("You do not have access to this conversation."), {
    statusCode: 403,
  });

async function participantIds(conversationId: number) {
  const [rows] = await db.query<(RowDataPacket & { user_id: number })[]>(
    "SELECT user_id FROM conversation_participants WHERE conversation_id=?",
    [conversationId],
  );
  return rows.map((row) => Number(row.user_id));
}

async function assertParticipant(userId: number, conversationId: number) {
  const [rows] = await db.query<RowDataPacket[]>(
    "SELECT 1 FROM conversation_participants WHERE conversation_id=? AND user_id=?",
    [conversationId, userId],
  );
  if (!rows.length) throw forbidden();
}

export async function listConversations(auth: Auth) {
  const [rows] = await db.query<RowDataPacket[]>(
    `SELECT c.id,c.kind,c.subject,c.status,c.updated_at updatedAt,
      (SELECT cm.body FROM conversation_messages cm WHERE cm.conversation_id=c.id AND cm.deleted_at IS NULL ORDER BY cm.id DESC LIMIT 1) lastMessage,
      (SELECT cm.created_at FROM conversation_messages cm WHERE cm.conversation_id=c.id AND cm.deleted_at IS NULL ORDER BY cm.id DESC LIMIT 1) lastMessageAt,
      (SELECT COUNT(*) FROM conversation_messages cm WHERE cm.conversation_id=c.id AND cm.sender_user_id<>? AND cm.id>COALESCE(cp.last_read_message_id,0) AND cm.deleted_at IS NULL) unread
     FROM conversation_participants cp JOIN conversations c ON c.id=cp.conversation_id
     WHERE cp.user_id=? ORDER BY COALESCE(lastMessageAt,c.updated_at) DESC`,
    [auth.userId, auth.userId],
  );
  for (const row of rows) {
    const [people] = await db.query<RowDataPacket[]>(
      `SELECT u.id,u.full_name fullName,u.role,up.last_seen_at lastSeenAt,
       CASE WHEN up.connection_count>0 AND up.last_seen_at>=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 60 SECOND) THEN TRUE ELSE FALSE END online,
       p.avatar_data avatarData
       FROM conversation_participants cp JOIN users u ON u.id=cp.user_id
       LEFT JOIN user_presence up ON up.user_id=u.id LEFT JOIN user_profiles p ON p.user_id=u.id
       WHERE cp.conversation_id=?`,
      [row.id],
    );
    row.participants = people;
  }
  return { items: rows };
}

export async function ensureDirect(auth: Auth, targetUserId: number) {
  if (targetUserId === auth.userId) throw forbidden();
  let allowed = false;
  if (auth.role === "user") {
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT 1 FROM client_ownerships WHERE client_user_id=? AND assigned_agent_id=? AND released_at IS NULL`,
      [auth.userId, targetUserId],
    );
    allowed = Boolean(rows.length);
  } else if (auth.role === "agent") {
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT 1 FROM client_ownerships WHERE client_user_id=? AND assigned_agent_id=? AND released_at IS NULL`,
      [targetUserId, auth.userId],
    );
    allowed = Boolean(rows.length);
  } else if (auth.role === "admin" && auth.organizationId) {
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT 1 FROM users WHERE id=? AND organization_id=? AND status='active'`,
      [targetUserId, auth.organizationId],
    );
    allowed = Boolean(rows.length);
  } else if (auth.role === "super_admin") allowed = true;
  if (!allowed) throw forbidden();

  const [existing] = await db.query<RowDataPacket[]>(
    `SELECT c.id FROM conversations c
     JOIN conversation_participants a ON a.conversation_id=c.id AND a.user_id=?
     JOIN conversation_participants b ON b.conversation_id=c.id AND b.user_id=?
     WHERE c.kind='direct' AND (SELECT COUNT(*) FROM conversation_participants x WHERE x.conversation_id=c.id)=2 LIMIT 1`,
    [auth.userId, targetUserId],
  );
  if (existing[0]) return { id: Number(existing[0].id) };
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [created] = await connection.execute<ResultSetHeader>(
      "INSERT INTO conversations(organization_id,kind,created_by) VALUES (?,'direct',?)",
      [auth.organizationId, auth.userId],
    );
    await connection.query(
      "INSERT INTO conversation_participants(conversation_id,user_id) VALUES (?,?),(?,?)",
      [created.insertId, auth.userId, created.insertId, targetUserId],
    );
    await connection.commit();
    return { id: created.insertId };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function createSupport(
  auth: Auth,
  subject: string,
  message: string,
  complaint: boolean,
) {
  let organizationId = auth.organizationId;
  if (!organizationId && auth.role === "user") {
    const [ownership] = await db.query<RowDataPacket[]>(
      "SELECT organization_id FROM client_ownerships WHERE client_user_id=? AND released_at IS NULL LIMIT 1",
      [auth.userId],
    );
    organizationId = ownership[0] ? Number(ownership[0].organization_id) : null;
  }
  const [recipients] = organizationId
    ? await db.query<(RowDataPacket & { id: number })[]>(
        "SELECT id FROM users WHERE organization_id=? AND role='admin' AND status='active' AND deleted_at IS NULL",
        [organizationId],
      )
    : await db.query<(RowDataPacket & { id: number })[]>(
        "SELECT id FROM users WHERE role='super_admin' AND status='active' AND deleted_at IS NULL",
      );
  if (!recipients.length)
    throw Object.assign(
      new Error("No support administrator is currently available."),
      { statusCode: 409 },
    );
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [created] = await connection.execute<ResultSetHeader>(
      "INSERT INTO conversations(organization_id,kind,subject,created_by) VALUES (?,?,?,?)",
      [
        organizationId,
        complaint ? "complaint" : "support",
        subject,
        auth.userId,
      ],
    );
    const ids = [auth.userId, ...recipients.map((row) => Number(row.id))];
    for (const id of new Set(ids))
      await connection.execute(
        "INSERT INTO conversation_participants(conversation_id,user_id) VALUES (?,?)",
        [created.insertId, id],
      );
    const [sent] = await connection.execute<ResultSetHeader>(
      "INSERT INTO conversation_messages(conversation_id,sender_user_id,body) VALUES (?,?,?)",
      [created.insertId, auth.userId, message],
    );
    await connection.commit();
    const adminIds = recipients.map((row) => Number(row.id));
    await createNotifications(
      adminIds,
      "support",
      complaint ? "New customer complaint" : "New support request",
      subject,
      "Messages",
    );
    publishToUsers(adminIds, {
      type: "message.created",
      data: { conversationId: created.insertId, id: sent.insertId },
    });
    return { id: created.insertId };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function messages(auth: Auth, conversationId: number) {
  await assertParticipant(auth.userId, conversationId);
  const [items] = await rawDb.query<RowDataPacket[]>(
    `SELECT m.id,m.conversation_id conversationId,m.sender_user_id senderUserId,m.message_type messageType,
     m.body,m.attachment_name attachmentName,m.attachment_mime attachmentMime,m.attachment_data attachmentData,m.created_at createdAt,u.full_name senderName
     FROM conversation_messages m JOIN users u ON u.id=m.sender_user_id
     WHERE m.conversation_id=? AND m.deleted_at IS NULL ORDER BY m.id ASC LIMIT 500`,
    [conversationId],
  );
  for (const item of items) item.attachmentData = await attachmentUrl(item.attachmentData, "messages");
  return { items };
}

export async function sendMessage(
  auth: Auth,
  conversationId: number,
  message: {
    body: string;
    attachmentName?: string;
    attachmentMime?: string;
    attachmentData?: string;
  },
) {
  await assertParticipant(auth.userId, conversationId);
  const messageType = message.attachmentMime?.startsWith("image/")
    ? "image"
    : message.attachmentMime?.startsWith("video/")
      ? "video"
      : message.attachmentMime?.startsWith("audio/")
        ? "audio"
        : message.attachmentMime
          ? "file"
          : "text";
  const storedAttachment = await storeImage(message.attachmentData, "messages");
  const [result] = await db.execute<ResultSetHeader>(
    "INSERT INTO conversation_messages(conversation_id,sender_user_id,message_type,body,attachment_name,attachment_mime,attachment_data) VALUES (?,?,?,?,?,?,?)",
    [
      conversationId,
      auth.userId,
      messageType,
      message.body || null,
      message.attachmentName || null,
      message.attachmentMime || null,
      storedAttachment,
    ],
  );
  const [sender] = await db.query<RowDataPacket[]>(
    "SELECT full_name FROM users WHERE id=?",
    [auth.userId],
  );
  const senderName = String(sender[0]?.full_name || "Phynxa user");
  const event = {
    id: result.insertId,
    conversationId,
    senderUserId: auth.userId,
    senderName,
    messageType,
    body: message.body,
    attachmentName: message.attachmentName,
    attachmentMime: message.attachmentMime,
    attachmentData: await attachmentUrl(storedAttachment, "messages"),
    createdAt: new Date().toISOString(),
  };
  const recipients = (await participantIds(conversationId)).filter(
    (id) => id !== auth.userId,
  );
  publishToUsers(recipients, { type: "message.created", data: event });
  await createNotifications(
    recipients,
    "message",
    `New message from ${senderName}`,
    (message.body || `Sent a ${messageType}`).slice(0, 180),
    "Messages",
  );
  return event;
}

export async function markConversationRead(auth: Auth, conversationId: number) {
  await assertParticipant(auth.userId, conversationId);
  const [latest] = await db.query<RowDataPacket[]>(
    "SELECT MAX(id) id FROM conversation_messages WHERE conversation_id=? AND deleted_at IS NULL",
    [conversationId],
  );
  const id = Number(latest[0]?.id || 0);
  const [updated] = await db.execute<ResultSetHeader>(
    `UPDATE conversation_participants SET last_read_message_id=?,last_read_at=UTC_TIMESTAMP(6)
     WHERE conversation_id=? AND user_id=? AND (last_read_message_id IS NULL OR last_read_message_id<?)`,
    [id || null, conversationId, auth.userId, id],
  );
  if (!updated.affectedRows) return { lastReadMessageId: id };
  const recipients = (await participantIds(conversationId)).filter(
    (userId) => userId !== auth.userId,
  );
  publishToUsers(recipients, {
    type: "message.read",
    data: { conversationId, userId: auth.userId, lastReadMessageId: id },
  });
  return { lastReadMessageId: id };
}

export async function listContacts(auth: Auth) {
  let sql = "";
  let params: unknown[] = [];
  if (auth.role === "user") {
    sql = `SELECT u.id,u.full_name fullName,u.role,p.avatar_data avatarData,
      CASE WHEN up.connection_count>0 AND up.last_seen_at>=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 60 SECOND) THEN TRUE ELSE FALSE END online,up.last_seen_at lastSeenAt
      FROM client_ownerships co JOIN users u ON u.id=co.assigned_agent_id
      LEFT JOIN user_profiles p ON p.user_id=u.id LEFT JOIN user_presence up ON up.user_id=u.id
      WHERE co.client_user_id=? AND co.released_at IS NULL`;
    params = [auth.userId];
  } else if (auth.role === "agent") {
    sql = `SELECT u.id,u.full_name fullName,u.role,p.avatar_data avatarData,
      CASE WHEN up.connection_count>0 AND up.last_seen_at>=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 60 SECOND) THEN TRUE ELSE FALSE END online,up.last_seen_at lastSeenAt
      FROM client_ownerships co JOIN users u ON u.id=co.client_user_id
      LEFT JOIN user_profiles p ON p.user_id=u.id LEFT JOIN user_presence up ON up.user_id=u.id
      WHERE co.assigned_agent_id=? AND co.released_at IS NULL`;
    params = [auth.userId];
  } else {
    sql = `SELECT u.id,u.full_name fullName,u.role,p.avatar_data avatarData,
      CASE WHEN up.connection_count>0 AND up.last_seen_at>=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 60 SECOND) THEN TRUE ELSE FALSE END online,up.last_seen_at lastSeenAt
      FROM users u LEFT JOIN user_profiles p ON p.user_id=u.id LEFT JOIN user_presence up ON up.user_id=u.id
      WHERE u.status='active' AND u.deleted_at IS NULL AND u.id<>? ${auth.role === "admin" ? "AND u.organization_id=?" : ""}
      ORDER BY u.full_name LIMIT 200`;
    params =
      auth.role === "admin"
        ? [auth.userId, auth.organizationId]
        : [auth.userId];
  }
  const [items] = await db.query<RowDataPacket[]>(sql, params);
  return { items };
}

export async function aiHistory(auth: Auth) {
  const [items] = await rawDb.query<RowDataPacket[]>(
    "SELECT id,role,content,attachment_name attachmentName,attachment_mime attachmentMime,attachment_data attachmentData,created_at createdAt FROM assistant_messages WHERE user_id=? ORDER BY id DESC LIMIT 100",
    [auth.userId],
  );
  for (const item of items) item.attachmentData = await attachmentUrl(item.attachmentData, "assistant");
  return { items: items.reverse() };
}
async function assertAiConversation(auth: Auth, id: number) {
  const [rows] = await db.query<RowDataPacket[]>(
    "SELECT id FROM ai_conversations WHERE id=? AND user_id=?",
    [id, auth.userId],
  );
  if (!rows[0])
    throw Object.assign(new Error("AI conversation not found."), {
      statusCode: 404,
    });
}
export async function aiConversations(auth: Auth) {
  const [items] = await db.query<RowDataPacket[]>(
    `SELECT ac.id,ac.title,ac.created_at createdAt,ac.updated_at updatedAt,(SELECT content FROM assistant_messages am WHERE am.conversation_id=ac.id ORDER BY am.id DESC LIMIT 1) preview FROM ai_conversations ac WHERE ac.user_id=? ORDER BY ac.updated_at DESC`,
    [auth.userId],
  );
  return { items };
}
export async function createAiConversation(auth: Auth) {
  const [r] = await db.execute<ResultSetHeader>(
    "INSERT INTO ai_conversations(user_id,title) VALUES (?,'New chat')",
    [auth.userId],
  );
  return {
    id: r.insertId,
    title: "New chat",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}
export async function aiConversationMessages(auth: Auth, id: number) {
  await assertAiConversation(auth, id);
  const [items] = await rawDb.query<RowDataPacket[]>(
    "SELECT id,role,content,attachment_name attachmentName,attachment_mime attachmentMime,attachment_data attachmentData,created_at createdAt FROM assistant_messages WHERE conversation_id=? AND user_id=? ORDER BY id",
    [id, auth.userId],
  );
  for (const item of items) item.attachmentData = await attachmentUrl(item.attachmentData, "assistant");
  return { items };
}
export async function aiConversationReply(
  req: FastifyRequest,
  id: number,
  message: string,
  attachment?: {
    attachmentName?: string;
    attachmentMime?: string;
    attachmentData?: string;
    extractedName?: string;
    ocrText?: string;
    documentNumber?: string;
    detectedExpiry?: string;
  },
) {
  await assertAiConversation(req.auth, id);
  return aiReply(req, message, attachment, id);
}
export async function deleteAiConversation(auth: Auth, id: number) {
  const [r] = await db.execute<ResultSetHeader>(
    "DELETE FROM ai_conversations WHERE id=? AND user_id=?",
    [id, auth.userId],
  );
  if (!r.affectedRows)
    throw Object.assign(new Error("AI conversation not found."), {
      statusCode: 404,
    });
}

export async function aiReply(
  req: FastifyRequest,
  message: string,
  attachment?: {
    attachmentName?: string;
    attachmentMime?: string;
    attachmentData?: string;
    extractedName?: string;
    ocrText?: string;
    documentNumber?: string;
    detectedExpiry?: string;
  },
  conversationId?: number,
) {
  const auth = req.auth;
  await db.execute(
    "INSERT INTO assistant_messages(conversation_id,user_id,role,content,attachment_name,attachment_mime,attachment_data,attachment_extracted_name,attachment_ocr_text,attachment_document_number,attachment_detected_expiry) VALUES (?,?,'user',?,?,?,?,?,?,?,?)",
    [
      conversationId || null,
      auth.userId,
      message || "",
      attachment?.attachmentName || null,
      attachment?.attachmentMime || null,
      await storeImage(attachment?.attachmentData || null, "assistant"),
      attachment?.extractedName || null,
      attachment?.ocrText || null,
      attachment?.documentNumber || null,
      attachment?.detectedExpiry || null,
    ],
  );
  if (conversationId) {
    const title = (
      message.trim() ||
      attachment?.attachmentName ||
      "New chat"
    ).slice(0, 80);
    await db.execute(
      "UPDATE ai_conversations SET title=IF(title='New chat',?,title),updated_at=UTC_TIMESTAMP(6) WHERE id=? AND user_id=?",
      [title, conversationId, auth.userId],
    );
  }
  const lower = message.toLowerCase();
  let answer =
    "I can help you find your assigned agent, create a support request, schedule a meeting, or understand your Phynxa workspace.";
  if (attachment?.attachmentMime)
    answer = `I received your ${attachment.attachmentMime.startsWith("image/") ? "image" : attachment.attachmentMime.startsWith("video/") ? "video" : attachment.attachmentMime.startsWith("audio/") ? "audio" : "document"}${attachment.attachmentName ? ` (${attachment.attachmentName})` : ""}. It is securely attached to this conversation. Add a question or contact your assigned agent if it needs manual review.`;
  if (lower.includes("agent") || lower.includes("contact")) {
    const contacts = await listContacts(auth);
    answer = contacts.items.length
      ? `You have ${contacts.items.length} available contact${contacts.items.length === 1 ? "" : "s"}: ${contacts.items
          .map((item) => item.fullName)
          .slice(0, 5)
          .join(", ")}. Open Messages to contact them securely.`
      : "No agent is assigned to your account yet. You can open a support request and an administrator will assist you.";
  } else if (
    lower.includes("complain") ||
    lower.includes("complaint") ||
    lower.includes("misbehav")
  ) {
    answer =
      "Open Messages, choose Support, enable ‘This is a complaint’, and submit the details. It will go directly to your company administrator and remain recorded in the support thread.";
  } else if (lower.includes("meeting") || lower.includes("appointment")) {
    answer =
      "Open Meetings, choose a linked contact, date and time, then send the invitation. Both participants will receive a real-time notification.";
  } else if (lower.includes("message") || lower.includes("chat")) {
    answer =
      "Open Messages to chat with your linked agent. Messages are delivered in real time and marked as read when the conversation is opened.";
  } else if (lower.includes("support") || lower.includes("problem")) {
    answer =
      "Use the Support button in Messages. Describe the issue and it will be routed directly to the correct company administrator, or platform support if your account is not assigned yet.";
  }
  const [history] = await db.query<RowDataPacket[]>(
    conversationId
      ? "SELECT role,content,attachment_name attachmentName,attachment_mime attachmentMime,attachment_data attachmentData,attachment_extracted_name extractedName,attachment_ocr_text ocrText,attachment_document_number documentNumber,attachment_detected_expiry detectedExpiry,created_at createdAt FROM assistant_messages WHERE conversation_id=? AND user_id=? ORDER BY id DESC LIMIT 40"
      : "SELECT role,content,attachment_name attachmentName,attachment_mime attachmentMime,attachment_data attachmentData,attachment_extracted_name extractedName,attachment_ocr_text ocrText,attachment_document_number documentNumber,attachment_detected_expiry detectedExpiry,created_at createdAt FROM assistant_messages WHERE user_id=? ORDER BY id DESC LIMIT 40",
    conversationId ? [conversationId, auth.userId] : [auth.userId],
  );
  const agent = await runCustomerAgent(
    req,
    history.reverse().map((item) => ({ role: String(item.role), content: String(item.content), createdAt: item.createdAt, attachmentName: item.attachmentName, attachmentMime: item.attachmentMime, attachmentData: item.attachmentData, extractedName: item.extractedName, ocrText: item.ocrText, documentNumber: item.documentNumber, detectedExpiry: item.detectedExpiry })),
    message,
    attachment,
  );
  answer = agent.reply;
  let voiceReply: Awaited<ReturnType<typeof synthesizeCustomerReply>> | null = null;
  try { voiceReply = await synthesizeCustomerReply(answer); }
  catch (error) { req.log.warn({ error: (error as Error).message }, "AI voice synthesis failed"); }
  const [created] = await db.execute<ResultSetHeader>(
    "INSERT INTO assistant_messages(conversation_id,user_id,role,content) VALUES (?,?,'assistant',?)",
    [conversationId || null, auth.userId, answer],
  );
  const data = {
    id: created.insertId,
    role: "assistant",
    content: answer,
    createdAt: new Date().toISOString(),
  };
  publishToUsers([auth.userId], { type: "ai.message", data });
  const voiceContent = voiceReply ? "" : answer;
  const voiceName = voiceReply?.attachmentName || "Phynxa AI voice reply";
  const voiceMime = voiceReply?.attachmentMime || "audio/x-phynxa-speech";
  const voiceData = voiceReply?.attachmentData || null;
  const [voiceCreated] = await db.execute<ResultSetHeader>(
    "INSERT INTO assistant_messages(conversation_id,user_id,role,content,attachment_name,attachment_mime,attachment_data) VALUES (?,?,'assistant',?,?,?,?)",
    [conversationId || null, auth.userId, voiceContent, voiceName, voiceMime, voiceData],
  );
  const voiceMessage = { id: voiceCreated.insertId, role: "assistant", content: voiceContent, attachmentName: voiceName, attachmentMime: voiceMime, attachmentData: voiceData || undefined, createdAt: new Date().toISOString() };
  publishToUsers([auth.userId], { type: "ai.message", data: voiceMessage });
  return { ...data, voiceMessage };
}
