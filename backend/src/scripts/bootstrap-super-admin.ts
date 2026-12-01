import type { RowDataPacket } from "mysql2";
import { z } from "zod";
import { db } from "../database/pool.js";
import { hashPassword } from "../utils/security.js";
import { signupSchema } from "../schemas/auth.schema.js";

const email = z.email().max(254).parse(process.env.SUPER_ADMIN_EMAIL).toLowerCase();
const rotatePassword = process.argv[2] === "--change-password";
const connection = await db.getConnection();
try {
  const [locks] = await connection.query<RowDataPacket[]>(
    "SELECT GET_LOCK('phynxa_first_admin', 30) AS acquired",
  );
  if (locks[0]?.acquired !== 1) throw new Error("Administrator setup is busy.");
  const [admins] = await connection.query<RowDataPacket[]>(
    "SELECT id,email FROM users WHERE role='super_admin' AND deleted_at IS NULL LIMIT 1",
  );
  if (rotatePassword && admins[0]?.email !== email)
    throw new Error("No matching super administrator.");
  if (admins.length && !rotatePassword) {
    console.log("Super administrator already provisioned.");
  } else {
    const [users] = await connection.query<RowDataPacket[]>("SELECT id FROM users LIMIT 1");
    if (!rotatePassword && users.length) throw new Error("First installation requires an empty user table.");
    let input = "";
    for await (const part of process.stdin) input += part;
    const password = input.replace(/\r?\n$/, "");
    if (!signupSchema.shape.password.safeParse(password).success)
      throw new Error("Use 12–128 characters with uppercase, lowercase, a digit and a symbol.");
    const hash = await hashPassword(password);
    if (rotatePassword) {
      await connection.beginTransaction();
      await connection.execute("UPDATE users SET password_hash=?,token_version=token_version+1 WHERE id=?", [hash, admins[0]!.id]);
      await connection.execute("UPDATE refresh_sessions SET revoked_at=UTC_TIMESTAMP(6) WHERE user_id=? AND revoked_at IS NULL", [admins[0]!.id]);
      await connection.commit();
      console.log("Super administrator password changed.");
    } else {
      const phone = signupSchema.shape.phone.parse(process.env.SUPER_ADMIN_PHONE);
      await connection.execute(
      "INSERT INTO users (role,full_name,email,phone_e164,password_hash,email_verified_at,status) VALUES ('super_admin','Super Admin',?,?,?,UTC_TIMESTAMP(6),'active')",
        [email, phone, hash],
      );
      console.log("Created the initial super administrator.");
    }
  }
} finally {
  connection.destroy();
  await db.end();
}
