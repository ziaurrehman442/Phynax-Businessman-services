import type { RawData } from "ws";
import { db } from "../database/pool.js";
import { verifyAccessToken } from "../utils/security.js";
import type { RowDataPacket } from "mysql2";

type SocketLike = {
  readyState: number;
  send(data: string): void;
  close(code?: number, reason?: string): void;
  on(event: "message", listener: (data: RawData) => void): void;
  on(event: "close" | "error", listener: () => void): void;
};

const clients = new Map<number, Set<SocketLike>>();

export async function authenticateRealtimeToken(token: string) {
  const { payload } = await verifyAccessToken(token);
  const userId = Number(payload.sub);
  const [rows] = await db.execute<
    (RowDataPacket & { token_version: number; status: string })[]
  >(
    "SELECT token_version,status FROM users WHERE id=? AND deleted_at IS NULL",
    [userId],
  );
  if (
    !rows[0] ||
    rows[0].status !== "active" ||
    rows[0].token_version !== payload.ver
  )
    throw new Error("Unauthorized");
  return userId;
}

export async function connectRealtime(userId: number, socket: SocketLike) {
  const connections = clients.get(userId) ?? new Set<SocketLike>();
  connections.add(socket);
  clients.set(userId, connections);
  await db.execute(
    `INSERT INTO user_presence(user_id,connection_count,last_seen_at) VALUES (?,1,UTC_TIMESTAMP(6))
     ON DUPLICATE KEY UPDATE connection_count=connection_count+1,last_seen_at=UTC_TIMESTAMP(6)`,
    [userId],
  );
  await publishPresence(userId, true);
}

export async function disconnectRealtime(userId: number, socket: SocketLike) {
  const connections = clients.get(userId);
  connections?.delete(socket);
  if (!connections?.size) clients.delete(userId);
  await db.execute(
    "UPDATE user_presence SET connection_count=GREATEST(connection_count-1,0),last_seen_at=UTC_TIMESTAMP(6) WHERE user_id=?",
    [userId],
  );
  if (!clients.has(userId)) await publishPresence(userId, false);
}

export function publishToUsers(userIds: number[], event: unknown) {
  const payload = JSON.stringify(event);
  for (const userId of new Set(userIds))
    for (const socket of clients.get(userId) ?? [])
      if (socket.readyState === 1) socket.send(payload);
}

async function publishPresence(userId: number, online: boolean) {
  const [rows] = await db.query<(RowDataPacket & { user_id: number })[]>(
    `SELECT DISTINCT cp2.user_id FROM conversation_participants cp1
     JOIN conversation_participants cp2 ON cp2.conversation_id=cp1.conversation_id
     WHERE cp1.user_id=? AND cp2.user_id<>?`,
    [userId, userId],
  );
  publishToUsers(
    rows.map((r) => Number(r.user_id)),
    {
      type: "presence.updated",
      data: { userId, online, lastSeenAt: new Date().toISOString() },
    },
  );
}

export async function heartbeat(userId: number) {
  await db.execute(
    "UPDATE user_presence SET last_seen_at=UTC_TIMESTAMP(6) WHERE user_id=?",
    [userId],
  );
}
