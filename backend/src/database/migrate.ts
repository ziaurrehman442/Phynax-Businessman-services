import { migrateImages } from "./migrate-images.js";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { db } from "./pool.js";

const dir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../migrations",
);
await db.query(
  `CREATE TABLE IF NOT EXISTS schema_migrations (version VARCHAR(100) PRIMARY KEY, applied_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6)) ENGINE=InnoDB`,
);
const [rows] = await db.query("SELECT version FROM schema_migrations");
const applied = new Set((rows as { version: string }[]).map((r) => r.version));
for (const file of (await fs.readdir(dir))
  .filter((f) => f.endsWith(".sql"))
  .sort()) {
  if (applied.has(file)) continue;
  const connection = await db.getConnection();
  try {
    const sql = await fs.readFile(path.join(dir, file), "utf8");
    for (const statement of sql
      .split(/;\s*(?:\r?\n|$)/)
      .map((s) => s.trim())
      .filter(Boolean))
      await connection.query(statement);
    await connection.query(
      "INSERT INTO schema_migrations (version) VALUES (?)",
      [file],
    );
    console.log(`Applied ${file}`);
  } finally {
    connection.release();
  }
}
try {
  console.log("Image records migrated:", await migrateImages());
} finally {
  await db.end();
}
