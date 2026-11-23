import { db } from "../database/pool.js";
import type { RowDataPacket } from "mysql2";
const email = process.argv[2]?.trim().toLowerCase();
if (!email) {
  console.error("Usage: npm run promote:super-admin -- user@example.com");
  process.exitCode = 1;
} else {
  const [existing] = await db.query<RowDataPacket[]>(
    "SELECT id,email FROM users WHERE role='super_admin' AND deleted_at IS NULL LIMIT 1",
  );
  if (existing[0]) {
    console.error(
      `A super administrator already exists (${existing[0].email}). No changes made.`,
    );
    process.exitCode = 1;
  } else {
    const [result] = await db.execute(
      "UPDATE users SET role='super_admin',organization_id=NULL,status='active',token_version=token_version+1 WHERE email=? AND deleted_at IS NULL",
      [email],
    );
    if ((result as any).affectedRows !== 1) {
      console.error(
        "No user found with that email. Sign up first, then run this command.",
      );
      process.exitCode = 1;
    } else
      console.log(
        `Promoted ${email} to super administrator. Sign in again to receive a new role token.`,
      );
  }
}
await db.end();
