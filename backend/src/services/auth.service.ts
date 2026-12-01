import crypto from "node:crypto";
import type { FastifyReply, FastifyRequest } from "fastify";
import { OAuth2Client } from "google-auth-library";
import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { db } from "../database/pool.js";
import { config } from "../config.js";
import {
  createAccessToken,
  digest,
  hashPassword,
  randomToken,
  safeEqual,
  verifyPassword,
} from "../utils/security.js";

type User = RowDataPacket & {
  id: number;
  organization_id: number | null;
  role: string;
  full_name: string;
  email: string | null;
  phone_e164: string | null;
  password_hash: string | null;
  status: string;
  token_version: number;
};
const google = new OAuth2Client(config.GOOGLE_CLIENT_ID);
const cookie = {
  path: "/api/auth",
  httpOnly: true,
  secure: config.NODE_ENV === "production",
  sameSite: "strict" as const,
  maxAge: 30 * 24 * 60 * 60,
};
const publicUser = (u: User) => ({
  id: u.id,
  fullName: u.full_name,
  email: u.email,
  phone: u.phone_e164,
  role: u.role,
  organizationId: u.organization_id,
});

async function audit(
  req: FastifyRequest,
  event: string,
  userId?: number,
  metadata?: object,
) {
  await db.execute(
    "INSERT INTO audit_events (actor_user_id,event_type,user_agent,metadata) VALUES (?,?,?,?)",
    [
      userId ?? null,
      event,
      req.headers["user-agent"]?.slice(0, 512) ?? null,
      JSON.stringify(metadata ?? {}),
    ],
  );
}
async function issueSession(
  user: User,
  req: FastifyRequest,
  reply: FastifyReply,
) {
  const raw = randomToken(48),
    id = crypto.randomUUID();
  await db.execute(
    "INSERT INTO refresh_sessions (id,user_id,token_hash,user_agent,expires_at) VALUES (?,?,?,?,DATE_ADD(UTC_TIMESTAMP(6), INTERVAL 30 DAY))",
    [
      id,
      user.id,
      digest(raw, config.REFRESH_TOKEN_PEPPER),
      req.headers["user-agent"]?.slice(0, 512) ?? null,
    ],
  );
  reply.setCookie("phynxa_refresh", `${id}.${raw}`, cookie);
  await db.execute(
    "UPDATE users SET last_login_at=UTC_TIMESTAMP(6) WHERE id=?",
    [user.id],
  );
  return { accessToken: await createAccessToken(user), user: publicUser(user) };
}
async function byEmail(email: string) {
  const [r] = await db.execute<User[]>(
    "SELECT * FROM users WHERE email=? AND deleted_at IS NULL LIMIT 1",
    [email],
  );
  return r[0];
}
async function byDestination(value: string) {
  const col = value.includes("@") ? "email" : "phone_e164";
  const [r] = await db.execute<User[]>(
    `SELECT * FROM users WHERE ${col}=? AND deleted_at IS NULL LIMIT 1`,
    [value],
  );
  return r[0];
}
async function maintenanceEnabled() {
  const [rows] = await db.query<RowDataPacket[]>(
    "SELECT setting_value value FROM platform_settings WHERE setting_key='general'",
  );
  const raw = rows[0]?.value;
  const value = typeof raw === "string" ? JSON.parse(raw) : raw;
  return value?.maintenanceMode === true;
}

export async function signup(
  data: { fullName: string; email: string; phone: string; password: string },
  req: FastifyRequest,
  reply: FastifyReply,
) {
  const [settings] = await db.query<RowDataPacket[]>(
    "SELECT setting_value value FROM platform_settings WHERE setting_key='general'",
  );
  const raw = settings[0]?.value;
  const general = typeof raw === "string" ? JSON.parse(raw) : raw;
  if (general?.allowPublicSignup === false)
    throw Object.assign(
      new Error("Public registration is currently disabled."),
      { statusCode: 403 },
    );
  const passwordHash = await hashPassword(data.password);
  try {
    const [result] = await db.execute<ResultSetHeader>(
      "INSERT INTO users (role,full_name,email,phone_e164,password_hash,status) VALUES ('user',?,?,?,?,'active')",
      [data.fullName, data.email, data.phone, passwordHash],
    );
    const user = await byEmail(data.email);
    if (!user) throw new Error("User creation failed");
    await audit(req, "auth.signup", result.insertId);
    return issueSession(user, req, reply);
  } catch (e: any) {
    if (e?.code === "ER_DUP_ENTRY")
      throw Object.assign(
        new Error("An account already exists for this email or phone."),
        { statusCode: 409 },
      );
    throw e;
  }
}
export async function passwordLogin(
  data: { email: string; password: string },
  req: FastifyRequest,
  reply: FastifyReply,
) {
  const user = await byEmail(data.email);
  const dummy =
    "$argon2id$v=19$m=65536,t=3,p=1$YWFhYWFhYWFhYWFhYWFhYQ$JzY8mH8je4kbFj7dmXnLK6x0FuFYXEyKcJUf4kdrR+Q";
  const valid = await verifyPassword(
    user?.password_hash ?? dummy,
    data.password,
  ).catch(() => false);
  if (!user || !valid || user.status !== "active") {
    await audit(req, "auth.login_failed", user?.id, { method: "password" });
    throw Object.assign(new Error("Invalid email or password."), {
      statusCode: 401,
    });
  }
  if (user.role !== "super_admin" && (await maintenanceEnabled()))
    throw Object.assign(
      new Error("Phynxa is temporarily unavailable for maintenance."),
      { statusCode: 503 },
    );
  await audit(req, "auth.login_success", user.id, { method: "password" });
  return issueSession(user, req, reply);
}
export async function requestOtp(destination: string, req: FastifyRequest) {
  const user = await byDestination(destination);
  if (!user || user.status !== "active") return;
  await db.execute(
    "UPDATE auth_otps SET consumed_at=UTC_TIMESTAMP(6) WHERE user_id=? AND purpose='login' AND consumed_at IS NULL",
    [user.id],
  );
  const code = String(crypto.randomInt(100000, 1000000));
  await db.execute(
    "INSERT INTO auth_otps (user_id,purpose,channel,destination,code_hash,expires_at) VALUES (?,'login',?,?,?,DATE_ADD(UTC_TIMESTAMP(6), INTERVAL 10 MINUTE))",
    [
      user.id,
      destination.includes("@") ? "email" : "sms",
      destination,
      digest(code, config.OTP_PEPPER),
    ],
  );
  const whatsappDestination = user.phone_e164 || (!destination.includes("@") ? destination : null);
  if(whatsappDestination){
    const{sendPlatformOtp}=await import("./whatsapp.service.js");
    if(await sendPlatformOtp(whatsappDestination,code).catch(()=>false)){await audit(req,"auth.otp_requested",user.id,{channel:"whatsapp"});return}
  }
  if (config.NODE_ENV === "development")
    req.log.info({ destination, code }, "Development OTP");
  else if (config.OTP_PROVIDER_URL)
    await fetch(config.OTP_PROVIDER_URL, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${config.OTP_PROVIDER_TOKEN ?? ""}`,
      },
      body: JSON.stringify({ destination, code, brand: "Phynxa" }),
    });
  await audit(req, "auth.otp_requested", user.id);
}
export async function verifyOtp(
  destination: string,
  code: string,
  req: FastifyRequest,
  reply: FastifyReply,
) {
  const [rows] = await db.execute<
    (RowDataPacket & {
      id: number;
      user_id: number;
      code_hash: string;
      attempts: number;
    })[]
  >(
    "SELECT id,user_id,code_hash,attempts FROM auth_otps WHERE destination=? AND purpose='login' AND consumed_at IS NULL AND expires_at>UTC_TIMESTAMP(6) ORDER BY id DESC LIMIT 1",
    [destination],
  );
  const otp = rows[0];
  if (
    !otp ||
    otp.attempts >= 5 ||
    !safeEqual(otp.code_hash, digest(code, config.OTP_PEPPER))
  ) {
    if (otp)
      await db.execute("UPDATE auth_otps SET attempts=attempts+1 WHERE id=?", [
        otp.id,
      ]);
    throw Object.assign(new Error("Invalid or expired verification code."), {
      statusCode: 401,
    });
  }
  await db.execute(
    "UPDATE auth_otps SET consumed_at=UTC_TIMESTAMP(6) WHERE id=?",
    [otp.id],
  );
  const user = (await byDestination(destination))!;
  if (user.role !== "super_admin" && (await maintenanceEnabled()))
    throw Object.assign(
      new Error("Phynxa is temporarily unavailable for maintenance."),
      { statusCode: 503 },
    );
  await audit(req, "auth.login_success", user.id, { method: "otp" });
  return issueSession(user, req, reply);
}
export async function googleLogin(
  credential: string,
  req: FastifyRequest,
  reply: FastifyReply,
) {
  if (!config.GOOGLE_CLIENT_ID)
    throw Object.assign(new Error("Google sign-in is disabled."), { statusCode: 503 });
  const ticket = await google.verifyIdToken({
    idToken: credential,
    audience: config.GOOGLE_CLIENT_ID,
  });
  const p = ticket.getPayload();
  if (!p?.sub || !p.email || !p.email_verified)
    throw Object.assign(new Error("Google account could not be verified."), {
      statusCode: 401,
    });
  let [identity] = await db.execute<(RowDataPacket & { user_id: number })[]>(
    "SELECT user_id FROM auth_identities WHERE provider='google' AND provider_subject=?",
    [p.sub],
  );
  let user: User | undefined;
  if (identity[0]) {
    const [u] = await db.execute<User[]>("SELECT * FROM users WHERE id=?", [
      identity[0].user_id,
    ]);
    user = u[0];
  } else {
    user = await byEmail(p.email.toLowerCase());
    if (!user) {
      const [r] = await db.execute<ResultSetHeader>(
        "INSERT INTO users (role,full_name,email,email_verified_at,status) VALUES ('user',?,?,UTC_TIMESTAMP(6),'active')",
        [
          p.name?.slice(0, 160) || p.email.split("@")[0] || "Phynxa user",
          p.email.toLowerCase(),
        ],
      );
      const [u] = await db.execute<User[]>("SELECT * FROM users WHERE id=?", [
        r.insertId,
      ]);
      user = u[0];
    }
    await db.execute(
      "INSERT INTO auth_identities (user_id,provider,provider_subject,provider_email) VALUES (?,'google',?,?)",
      [user!.id, p.sub, p.email.toLowerCase()],
    );
  }
  if (!user || user.status !== "active")
    throw Object.assign(new Error("Account is unavailable."), {
      statusCode: 403,
    });
  if (user.role !== "super_admin" && (await maintenanceEnabled()))
    throw Object.assign(
      new Error("Phynxa is temporarily unavailable for maintenance."),
      { statusCode: 503 },
    );
  await audit(req, "auth.login_success", user.id, { method: "google" });
  return issueSession(user, req, reply);
}
export async function refresh(
  rawCookie: string | undefined,
  req: FastifyRequest,
  reply: FastifyReply,
) {
  if (!rawCookie)
    throw Object.assign(new Error("Session required."), { statusCode: 401 });
  const [id, raw] = rawCookie.split(".");
  if (!id || !raw)
    throw Object.assign(new Error("Invalid session."), { statusCode: 401 });
  const [rows] = await db.execute<
    (RowDataPacket & { user_id: number; token_hash: string })[]
  >(
    "SELECT user_id,token_hash FROM refresh_sessions WHERE id=? AND revoked_at IS NULL AND expires_at>UTC_TIMESTAMP(6)",
    [id],
  );
  const session = rows[0];
  if (
    !session ||
    !safeEqual(session.token_hash, digest(raw, config.REFRESH_TOKEN_PEPPER))
  )
    throw Object.assign(new Error("Invalid session."), { statusCode: 401 });
  await db.execute(
    "UPDATE refresh_sessions SET revoked_at=UTC_TIMESTAMP(6) WHERE id=?",
    [id],
  );
  const [users] = await db.execute<User[]>(
    "SELECT * FROM users WHERE id=? AND status='active'",
    [session.user_id],
  );
  return issueSession(users[0]!, req, reply);
}
export async function logout(
  rawCookie: string | undefined,
  reply: FastifyReply,
) {
  const id = rawCookie?.split(".")[0];
  if (id)
    await db.execute(
      "UPDATE refresh_sessions SET revoked_at=UTC_TIMESTAMP(6) WHERE id=?",
      [id],
    );
  reply.clearCookie("phynxa_refresh", { path: "/api/auth" });
}
