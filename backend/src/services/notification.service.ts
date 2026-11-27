import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { db } from "../database/pool.js";
import { publishToUsers } from "./realtime.service.js";

export async function createNotifications(
  userIds: number[],
  type:
    | "system"
    | "security"
    | "payment"
    | "request"
    | "backup"
    | "message"
    | "support"
    | "meeting",
  title: string,
  message: string,
  link: string | null = null,
) {
  for (const userId of new Set(userIds)) {
    const [result] = await db.execute<ResultSetHeader>(
      "INSERT INTO platform_notifications(user_id,type,title,message,link) VALUES (?,?,?,?,?)",
      [userId, type, title, message, link],
    );
    publishToUsers([userId], {
      type: "notification.created",
      data: {
        id: result.insertId,
        type,
        title,
        message,
        link,
        readAt: null,
        createdAt: new Date().toISOString(),
      },
    });
    await db.execute(
      "INSERT IGNORE INTO whatsapp_notification_deliveries(notification_id,user_id,status,next_attempt_at) VALUES (?,?,'pending',NOW(6))",
      [result.insertId, userId],
    );
    void sendPush(userId, title, message, link);
    void sendWhatsapp(Number(result.insertId), userId, title, message).catch(()=>console.warn("Could not update WhatsApp delivery queue."));
  }
}

async function sendWhatsapp(notificationId: number, userId: number, title: string, message: string) {
  const [claim]=await db.execute<ResultSetHeader>(
    "UPDATE whatsapp_notification_deliveries SET next_attempt_at=DATE_ADD(NOW(6),INTERVAL 5 MINUTE) WHERE notification_id=? AND status IN ('pending','retry') AND (next_attempt_at IS NULL OR next_attempt_at<=NOW(6))",
    [notificationId]);
  if(!claim.affectedRows)return;
  try {
    const { sendPlatformNotification } = await import("./whatsapp.service.js");
    const outcome = await sendPlatformNotification(userId, title, message);
    if(outcome==="missing_recipient" || outcome==="disabled"){
      await db.execute("UPDATE whatsapp_notification_deliveries SET status='failed',last_error=?,next_attempt_at=NULL WHERE notification_id=?",
        [outcome==="disabled"?"WhatsApp notifications disabled by recipient.":"No active recipient WhatsApp phone number.",notificationId]);
      return;
    }
    if(outcome==="sender_offline"){
      await db.execute("UPDATE whatsapp_notification_deliveries SET status='retry',last_error='Waiting for the primary WhatsApp sender.',next_attempt_at=DATE_ADD(NOW(6),INTERVAL 1 MINUTE) WHERE notification_id=?",[notificationId]);
      return;
    }
    await db.execute(
      "UPDATE whatsapp_notification_deliveries SET status='sent',attempts=attempts+1,last_error=NULL,next_attempt_at=NULL,sent_at=NOW(6) WHERE notification_id=?",
      [notificationId],
    );
  } catch (error) {
    const detail = String((error as Error).message || error);
    const permanent = Boolean((error as Error & { permanent?: boolean }).permanent) || /recipient phone number is not registered on WhatsApp/i.test(detail);
    if (!permanent) console.warn("WhatsApp notification delivery error", detail);
    await db.execute(
      "UPDATE whatsapp_notification_deliveries SET status=IF(? OR attempts>=19,'failed','retry'),attempts=attempts+1,last_error=?,next_attempt_at=IF(status='failed',NULL,DATE_ADD(NOW(6),INTERVAL 1 MINUTE)) WHERE notification_id=? AND status<>'sent'",
      [permanent ? 1 : 0, detail.slice(0, 500), notificationId],
    );
  }
}

export async function processPendingWhatsappNotifications() {
  await db.execute(
    "UPDATE whatsapp_notification_deliveries d JOIN platform_notifications n ON n.id=d.notification_id SET d.status='failed',d.last_error='Skipped stale WhatsApp notification after reconnect.',d.next_attempt_at=NULL WHERE d.status IN ('pending','retry') AND n.created_at<DATE_SUB(NOW(6),INTERVAL 5 MINUTE)",
  );
  const [items] = await db.query<RowDataPacket[]>(
    `SELECT d.notification_id notificationId,d.user_id userId,n.title,n.message
       FROM whatsapp_notification_deliveries d
       JOIN platform_notifications n ON n.id=d.notification_id
      WHERE d.status IN ('pending','retry') AND d.attempts<20
        AND n.created_at>=DATE_SUB(NOW(6),INTERVAL 5 MINUTE)
        AND (d.next_attempt_at IS NULL OR d.next_attempt_at<=NOW(6))
      ORDER BY d.id LIMIT 50`,
  );
  for (const item of items)
    await sendWhatsapp(Number(item.notificationId), Number(item.userId), String(item.title), String(item.message));
}

export async function processDocumentExpiryReminders() {
  const [documents] = await db.query<RowDataPacket[]>(
    `SELECT d.id,d.customer_user_id customerUserId,d.organization_id organizationId,
            d.request_id requestId,d.expires_at expiresAt,dt.name documentType,
            COALESCE(m.full_name,u.full_name) holderName,
            DATEDIFF(d.expires_at,CURDATE()) daysLeft
       FROM request_documents d
       JOIN document_types dt ON dt.id=d.document_type_id
       JOIN users u ON u.id=d.customer_user_id
       LEFT JOIN customer_family_members m ON m.id=d.member_id
      WHERE d.expires_at IS NOT NULL
        AND DATEDIFF(d.expires_at,CURDATE()) IN (30,7,2,0)`,
  );
  for (const document of documents) {
    const [claim] = await db.execute<ResultSetHeader>(
      "INSERT IGNORE INTO document_expiry_reminders(document_id,days_before) VALUES (?,?)",
      [document.id, document.daysLeft],
    );
    if (!claim.affectedRows) continue;
    const recipients = new Set<number>([Number(document.customerUserId)]);
    if (document.requestId) {
      const [agents] = await db.query<RowDataPacket[]>(
        "SELECT assigned_agent_id id FROM platform_requests WHERE id=? AND assigned_agent_id IS NOT NULL",
        [document.requestId],
      );
      if (agents[0]?.id) recipients.add(Number(agents[0].id));
    }
    const [admins] = await db.query<RowDataPacket[]>(
      "SELECT id FROM users WHERE organization_id=? AND role='admin' AND status='active' AND deleted_at IS NULL",
      [document.organizationId],
    );
    admins.forEach((admin) => recipients.add(Number(admin.id)));
    const expired = Number(document.daysLeft) === 0;
    const title = expired ? "Document expires today" : `Document expires in ${document.daysLeft} days`;
    const message = `${document.documentType} for ${document.holderName} ${expired ? "expires today" : `will expire on ${new Date(document.expiresAt).toLocaleDateString("en-GB")}`}.`;
    await createNotifications([...recipients], "system", title, message, "Documents");
  }
}

async function sendPush(
  userId: number,
  title: string,
  body: string,
  link: string | null,
) {
  try {
    const [tokens] = await db.query<(RowDataPacket & { token: string })[]>(
      "SELECT token FROM device_push_tokens WHERE user_id=? AND active=1",
      [userId],
    );
    if (!tokens.length) return;
    const response = await fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify(
        tokens.map(({ token }) => ({
          to: token,
          title,
          body,
          sound: "default",
          channelId: "updates",
          data: { link },
        })),
      ),
    });
    if (!response.ok)
      console.warn("Expo push delivery failed", response.status);
  } catch (error) {
    console.warn("Push notification delivery error", (error as Error).message);
  }
}

export async function registerDevice(
  userId: number,
  token: string,
  platform: "android" | "ios",
) {
  await db.execute(
    `INSERT INTO device_push_tokens(user_id,token,platform,active,last_used_at) VALUES (?,?,?,1,UTC_TIMESTAMP(6))
     ON DUPLICATE KEY UPDATE user_id=VALUES(user_id),platform=VALUES(platform),active=1,last_used_at=UTC_TIMESTAMP(6)`,
    [userId, token, platform],
  );
  return { registered: true };
}

export async function listNotifications(userId: number) {
  const [items] = await db.query<RowDataPacket[]>(
    `SELECT id,type,title,message,link,read_at readAt,created_at createdAt
     FROM platform_notifications WHERE user_id=? ORDER BY id DESC LIMIT 100`,
    [userId],
  );
  return { items, unread: items.filter((item) => !item.readAt).length };
}

export async function readNotification(userId: number, id: number) {
  const [updated] = await db.execute<ResultSetHeader>(
    "UPDATE platform_notifications SET read_at=UTC_TIMESTAMP(6) WHERE id=? AND user_id=? AND read_at IS NULL",
    [id, userId],
  );
  if (updated.affectedRows)
    publishToUsers([userId], { type: "notification.read", data: { id } });
  return { id };
}

export async function readAllNotifications(userId: number) {
  const [updated] = await db.execute<ResultSetHeader>(
    "UPDATE platform_notifications SET read_at=UTC_TIMESTAMP(6) WHERE user_id=? AND read_at IS NULL",
    [userId],
  );
  if (updated.affectedRows)
    publishToUsers([userId], { type: "notification.read_all", data: {} });
  return { success: true };
}
