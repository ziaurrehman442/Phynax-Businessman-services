import { storeImage } from "../database/images.js";
import type { FastifyRequest } from "fastify";
import type { RowDataPacket } from "mysql2";
import { db } from "../database/pool.js";
export async function getProfile(userId: number) {
  const [rows] = await db.query<RowDataPacket[]>(
    `SELECT u.id,u.full_name fullName,u.email,u.phone_e164 phone,u.role,u.organization_id organizationId,o.name organizationName,p.avatar_data avatarData,COALESCE(p.locale,'en') locale,p.notification_preferences notificationPreferences,p.whatsapp_e164 whatsappPhone FROM users u LEFT JOIN organizations o ON o.id=u.organization_id LEFT JOIN user_profiles p ON p.user_id=u.id WHERE u.id=? AND u.deleted_at IS NULL`,
    [userId],
  );
  if (!rows[0])
    throw Object.assign(new Error("Profile not found."), { statusCode: 404 });
  const row = rows[0];
  const defaults = { whatsapp: true, expiry: true, ai: true, services: false, agents: true };
  let stored: unknown = row.notificationPreferences;
  if (typeof stored === "string") {
    try { stored = JSON.parse(stored); } catch { stored = null; }
  }
  const source = stored && typeof stored === "object" ? stored as Record<string, unknown> : {};
  row.notificationPreferences = Object.fromEntries(
    Object.entries(defaults).map(([key, fallback]) => [key, typeof source[key] === "boolean" ? source[key] : fallback]),
  );
  return row;
}
export async function updateProfile(
  userId: number,
  data: any,
  req: FastifyRequest,
) {
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    await connection.execute(
      "UPDATE users SET full_name=?,phone_e164=? WHERE id=?",
      [data.fullName, data.phone ?? null, userId],
    );
    await connection.execute(
      `INSERT INTO user_profiles (user_id,avatar_data,locale,notification_preferences,whatsapp_e164) VALUES (?,?,?,?,?)
       ON DUPLICATE KEY UPDATE avatar_data=VALUES(avatar_data),locale=VALUES(locale),notification_preferences=COALESCE(VALUES(notification_preferences),notification_preferences),whatsapp_e164=COALESCE(VALUES(whatsapp_e164),whatsapp_e164)`,
      [userId, await storeImage(data.avatarData, "profiles"), data.locale, data.notificationPreferences ? JSON.stringify(data.notificationPreferences) : null, data.whatsappPhone ?? null],
    );
    if (data.whatsappPhone !== undefined)
      await connection.execute("UPDATE user_profiles SET whatsapp_e164=? WHERE user_id=?", [data.whatsappPhone, userId]);
    await connection.execute(
      "INSERT INTO audit_events (actor_user_id,event_type,entity_type,entity_id,user_agent,metadata) VALUES (?,'profile.updated','user',?,?,?)",
      [
        userId,
        String(userId),
        req.headers["user-agent"]?.slice(0, 512) ?? null,
        JSON.stringify({
          locale: data.locale,
          avatarUpdated: data.avatarData !== undefined,
        }),
      ],
    );
    await connection.commit();
    return getProfile(userId);
  } catch (e) {
    await connection.rollback();
    if ((e as any)?.code === "ER_DUP_ENTRY")
      throw Object.assign(new Error("That phone number is already in use."), {
        statusCode: 409,
      });
    throw e;
  } finally {
    connection.release();
  }
}
