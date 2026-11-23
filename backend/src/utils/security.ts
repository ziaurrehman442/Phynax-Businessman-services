import crypto from "node:crypto";
import argon2 from "argon2";
import { SignJWT, jwtVerify } from "jose";
import { config } from "../config.js";

const accessKey = new TextEncoder().encode(config.JWT_ACCESS_SECRET);
export const hashPassword = (value: string) =>
  argon2.hash(value, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 1,
  });
export const verifyPassword = (hash: string, value: string) =>
  argon2.verify(hash, value);
export const randomToken = (bytes = 32) =>
  crypto.randomBytes(bytes).toString("base64url");
export const digest = (value: string, pepper: string) =>
  crypto.createHmac("sha256", pepper).update(value).digest("hex");
export const safeEqual = (a: string, b: string) =>
  a.length === b.length &&
  crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
export const createAccessToken = (user: {
  id: number;
  role: string;
  organization_id: number | null;
  token_version: number;
}) =>
  new SignJWT({
    role: user.role,
    org: user.organization_id,
    ver: user.token_version,
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject(String(user.id))
    .setIssuer("phynxa-api")
    .setAudience("phynxa-app")
    .setIssuedAt()
    .setExpirationTime("10m")
    .sign(accessKey);
export const verifyAccessToken = (token: string) =>
  jwtVerify(token, accessKey, { issuer: "phynxa-api", audience: "phynxa-app" });
const encryptionKey = crypto
  .createHash("sha256")
  .update(`${config.JWT_ACCESS_SECRET}:phynxa-data-v1`)
  .digest();
export function encryptSecret(value: string) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", encryptionKey, iv);
  const encrypted = Buffer.concat([
    cipher.update(value, "utf8"),
    cipher.final(),
  ]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString(
    "base64url",
  );
}
export function decryptSecret(value: string) {
  const raw = Buffer.from(value, "base64url");
  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    encryptionKey,
    raw.subarray(0, 12),
  );
  decipher.setAuthTag(raw.subarray(12, 28));
  return Buffer.concat([
    decipher.update(raw.subarray(28)),
    decipher.final(),
  ]).toString("utf8");
}
