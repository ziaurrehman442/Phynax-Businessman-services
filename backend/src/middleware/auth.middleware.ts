import type { FastifyReply, FastifyRequest } from "fastify";
import type { RowDataPacket } from "mysql2";
import { db } from "../database/pool.js";
import { verifyAccessToken } from "../utils/security.js";

export async function authenticate(req: FastifyRequest, _reply: FastifyReply) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer "))
    throw Object.assign(new Error("Authentication required."), {
      statusCode: 401,
    });
  try {
    const { payload } = await verifyAccessToken(header.slice(7));
    const userId = Number(payload.sub);
    const [rows] = await db.execute<
      (RowDataPacket & {
        role: string;
        organization_id: number | null;
        token_version: number;
        status: string;
      })[]
    >(
      "SELECT role,organization_id,token_version,status FROM users WHERE id=? AND deleted_at IS NULL",
      [userId],
    );
    const user = rows[0];
    if (!user || user.status !== "active" || user.token_version !== payload.ver)
      throw new Error();
    req.auth = {
      userId,
      role: user.role as FastifyRequest["auth"]["role"],
      organizationId: user.organization_id,
      tokenVersion: user.token_version,
    };
  } catch {
    throw Object.assign(new Error("Invalid or expired access token."), {
      statusCode: 401,
    });
  }
}
export async function requireSuperAdmin(
  req: FastifyRequest,
  _reply: FastifyReply,
) {
  if (req.auth.role !== "super_admin")
    throw Object.assign(new Error("Super administrator access required."), {
      statusCode: 403,
    });
}
