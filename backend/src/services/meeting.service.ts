import type { FastifyRequest } from "fastify";
import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { db } from "../database/pool.js";
import { createNotifications } from "./notification.service.js";
import { publishToUsers } from "./realtime.service.js";
import { randomUUID } from "node:crypto";

type Auth = FastifyRequest["auth"];
const forbidden = () =>
  Object.assign(new Error("Meeting access denied."), { statusCode: 403 });

async function canUseParticipant(auth: Auth, target: number) {
  if (target === auth.userId) return true;
  if (auth.role === "super_admin") return true;
  if (auth.role === "admin") {
    const [rows] = await db.query<RowDataPacket[]>(
      "SELECT 1 FROM users WHERE id=? AND organization_id=?",
      [target, auth.organizationId],
    );
    return Boolean(rows.length);
  }
  if (auth.role === "agent") {
    const [rows] = await db.query<RowDataPacket[]>(
      "SELECT 1 FROM client_ownerships WHERE client_user_id=? AND assigned_agent_id=? AND released_at IS NULL",
      [target, auth.userId],
    );
    return Boolean(rows.length);
  }
  const [rows] = await db.query<RowDataPacket[]>(
    "SELECT 1 FROM client_ownerships WHERE client_user_id=? AND assigned_agent_id=? AND released_at IS NULL",
    [auth.userId, target],
  );
  return Boolean(rows.length);
}

export async function listMeetings(auth: Auth) {
  const [items] = await db.query<RowDataPacket[]>(
    `SELECT m.id,m.title,m.description,m.starts_at startsAt,m.duration_minutes durationMinutes,
     m.meeting_url meetingUrl,m.status,m.created_by createdBy,m.conversation_id conversationId,
     mp.response,u.full_name createdByName
     FROM meeting_participants mp JOIN meetings m ON m.id=mp.meeting_id JOIN users u ON u.id=m.created_by
     WHERE mp.user_id=? ORDER BY m.starts_at DESC LIMIT 100`,
    [auth.userId],
  );
  for (const item of items) {
    const [people] = await db.query<RowDataPacket[]>(
      `SELECT u.id,u.full_name fullName,u.role,mp.response FROM meeting_participants mp
       JOIN users u ON u.id=mp.user_id WHERE mp.meeting_id=?`,
      [item.id],
    );
    item.participants = people;
  }
  return { items };
}

export async function createMeeting(
  auth: Auth,
  input: {
    title: string;
    description?: string | null;
    startsAt: string;
    durationMinutes: number;
    participantIds: number[];
    conversationId?: number | null;
    meetingUrl?: string | null;
  },
) {
  const participants = [...new Set([auth.userId, ...input.participantIds])];
  for (const id of participants)
    if (!(await canUseParticipant(auth, id))) throw forbidden();
  if (input.conversationId) {
    const [access] = await db.query<RowDataPacket[]>(
      "SELECT 1 FROM conversation_participants WHERE conversation_id=? AND user_id=?",
      [input.conversationId, auth.userId],
    );
    if (!access.length) throw forbidden();
  }
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const roomToken = randomUUID();
    const meetingUrl = input.meetingUrl ??
      `https://meet.jit.si/Phynxa-${roomToken}#config.prejoinPageEnabled=false&config.enableLobby=false&config.requireDisplayName=false`;
    const [created] = await connection.execute<ResultSetHeader>(
      `INSERT INTO meetings(organization_id,conversation_id,title,description,starts_at,duration_minutes,meeting_url,room_token,created_by)
       VALUES (?,?,?,?,?,?,?,?,?)`,
      [
        auth.organizationId,
        input.conversationId ?? null,
        input.title,
        input.description ?? null,
        new Date(input.startsAt),
        input.durationMinutes,
        meetingUrl,
        roomToken,
        auth.userId,
      ],
    );
    for (const userId of participants)
      await connection.execute(
        "INSERT INTO meeting_participants(meeting_id,user_id,response,notified_at) VALUES (?,?,?,UTC_TIMESTAMP(6))",
        [
          created.insertId,
          userId,
          // Linked Phynxa users are authenticated before they can see this
          // unguessable room URL, so invitations do not require host approval.
          "accepted",
        ],
      );
    await connection.commit();
    const recipients = participants.filter((id) => id !== auth.userId);
    await createNotifications(
      recipients,
      "meeting",
      "New meeting invitation",
      input.title,
      "Meetings",
    );
    publishToUsers(recipients, {
      type: "meeting.created",
      data: { id: created.insertId },
    });
    return { id: created.insertId, meetingUrl };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function processMeetingReminders() {
  const [due] = await db.query<RowDataPacket[]>(
    `SELECT id,title,starts_at startsAt,meeting_url meetingUrl,reminder_10_sent_at reminderSent,start_notified_at startSent
     FROM meetings WHERE status='scheduled'
       AND starts_at BETWEEN DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 2 MINUTE) AND DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 11 MINUTE)
       AND (reminder_10_sent_at IS NULL OR start_notified_at IS NULL)`,
  );
  for (const meeting of due) {
    const minutes =
      (new Date(meeting.startsAt).getTime() - Date.now()) / 60_000;
    const start = minutes <= 0;
    const column = start ? "start_notified_at" : "reminder_10_sent_at";
    if ((start && meeting.startSent) || (!start && meeting.reminderSent))
      continue;
    const [claim] = await db.execute<ResultSetHeader>(
      `UPDATE meetings SET ${column}=UTC_TIMESTAMP(6)${start ? ",status='in_progress'" : ""} WHERE id=? AND ${column} IS NULL`,
      [meeting.id],
    );
    if (!claim.affectedRows) continue;
    const [people] = await db.query<(RowDataPacket & { user_id: number })[]>(
      "SELECT user_id FROM meeting_participants WHERE meeting_id=? AND response<>'declined'",
      [meeting.id],
    );
    const recipients = people.map((p) => Number(p.user_id));
    await createNotifications(
      recipients,
      "meeting",
      start ? "Meeting started" : "Meeting starts in 10 minutes",
      String(meeting.title),
      String(meeting.meetingUrl || "Meetings"),
    );
    publishToUsers(recipients, {
      type: start ? "meeting.started" : "meeting.reminder",
      data: { id: Number(meeting.id), meetingUrl: meeting.meetingUrl },
    });
  }
}

export async function updateMeetingStatus(
  auth: Auth,
  id: number,
  status: string,
) {
  const [rows] = await db.query<RowDataPacket[]>(
    "SELECT created_by FROM meetings WHERE id=?",
    [id],
  );
  if (
    !rows[0] ||
    (Number(rows[0].created_by) !== auth.userId &&
      !["admin", "super_admin"].includes(auth.role))
  )
    throw forbidden();
  await db.execute("UPDATE meetings SET status=? WHERE id=?", [status, id]);
  const [people] = await db.query<(RowDataPacket & { user_id: number })[]>(
    "SELECT user_id FROM meeting_participants WHERE meeting_id=?",
    [id],
  );
  const recipients = people.map((p) => Number(p.user_id));
  publishToUsers(recipients, { type: "meeting.updated", data: { id, status } });
  return { id, status };
}

export async function respondMeeting(auth: Auth, id: number, response: string) {
  const [result] = await db.execute<ResultSetHeader>(
    "UPDATE meeting_participants SET response=? WHERE meeting_id=? AND user_id=?",
    [response, id, auth.userId],
  );
  if (!result.affectedRows) throw forbidden();
  const [meeting] = await db.query<RowDataPacket[]>(
    "SELECT created_by FROM meetings WHERE id=?",
    [id],
  );
  if (meeting[0])
    publishToUsers([Number(meeting[0].created_by)], {
      type: "meeting.response",
      data: { id, userId: auth.userId, response },
    });
  return { id, response };
}
