import type { RowDataPacket } from "mysql2/promise";
import { rawDb } from "./pool.js";
import { auditImages, imageFolders, imageColumns, loadImage, storeBuilderImage, storeImage } from "./images.js";

export async function migrateImages() {
  const connection = await rawDb.getConnection();
  let migrated = 0;
  try {
    for (const [table, column] of Object.entries({ ...imageColumns, audit_events: "metadata" })) {
      const key = table === "user_profiles" ? "user_id" : "id";
      const audit = table === "audit_events";
      const builder = table === "builder_images";
      const legacy = "disk-image:" + "_".repeat(64) + ":%";
      const pending = audit ? `(JSON_SEARCH(metadata, 'one', 'data:image/%') IS NOT NULL OR JSON_SEARCH(metadata, 'one', '${legacy}') IS NOT NULL)`
        : builder ? `(bytes NOT LIKE 'disk-image:%' OR bytes LIKE '${legacy}')`
          : `(${column} LIKE 'data:image/%' OR ${column} LIKE '${legacy}')`;
      let after: number | string | undefined;
      for (;;) {
        const [ids] = await connection.query<RowDataPacket[]>(
          `SELECT ${key} id FROM ${table} WHERE ${pending} ${after === undefined ? "" : "AND " + key + ">?"} ORDER BY ${key} LIMIT 100`,
          after === undefined ? [] : [after]);
        if (!ids.length) break;
        for (const { id } of ids) {
          after = id;
          await connection.beginTransaction();
          try {
            const [rows] = await connection.query<RowDataPacket[]>(
              `SELECT ${column} payload FROM ${table} WHERE ${key}=? AND ${pending} FOR UPDATE`, [id]);
            if (rows.length) {
              const value = rows[0]!.payload;
              const original = audit ? await auditImages(typeof value === "string" ? JSON.parse(value) : value, true) : await loadImage(value);
              const stored = audit ? await auditImages(original, false, false) : builder ? await storeBuilderImage(original, false) : await storeImage(original, imageFolders[table as keyof typeof imageFolders], false);
              const restored = audit ? await auditImages(stored, true) : await loadImage(stored);
              const verified = builder ? original.equals(restored) : audit ? JSON.stringify(restored) === JSON.stringify(original) : restored === original;
              if (!verified) throw new Error(`Image verification failed for ${table} row ${id}`);
              await connection.query(`UPDATE ${table} SET ${column}=? WHERE ${key}=?`, [audit ? JSON.stringify(stored) : stored, id]);
              migrated++;
            }
            await connection.commit();
          } catch (error) {
            await connection.rollback();
            throw error;
          }
        }
      }
    }
  } finally {
    connection.release();
  }
  return migrated;
}
