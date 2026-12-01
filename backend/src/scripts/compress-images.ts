import { stat } from "node:fs/promises";
import type { RowDataPacket } from "mysql2/promise";
import { imageColumns, imageFile, imageFolders, optimizeReference } from "../database/images.js";
import { rawDb } from "../database/pool.js";

const measured = new Map<string, { before: number; after: number }>();
async function optimize(value: string) {
  const match = /^disk-image:([a-z-]+)\/([a-f0-9]{64}):([a-z0-9.+/-]+)$/i.exec(value);
  if (!match) return value;
  const output = await optimizeReference(value);
  if (!measured.has(value)) {
    const folder = match[1] as typeof imageFolders[keyof typeof imageFolders];
    const newHash = output.split("/")[1]!.split(":")[0]!;
    const before = await stat(imageFile(folder, match[2]!, match[3]!));
    const after = await stat(imageFile(folder, newHash, match[3]!));
    measured.set(value, { before: before.size, after: after.size });
  }
  return output;
}
async function optimizeJson(value: any): Promise<any> {
  if (typeof value === "string") return optimize(value);
  if (Array.isArray(value)) return Promise.all(value.map(optimizeJson));
  if (value && typeof value === "object") {
    for (const key of Object.keys(value)) value[key] = await optimizeJson(value[key]);
  }
  return value;
}
let changed = 0;
try {
  for (const [table, column] of Object.entries({ ...imageColumns, audit_events: "metadata" })) {
    const key = table === "user_profiles" ? "user_id" : "id";
    const audit = table === "audit_events";
    const condition = audit ? "JSON_SEARCH(metadata,'one','disk-image:%') IS NOT NULL" : column + " LIKE 'disk-image:%'";
    let cursor: number | string | undefined;
    for (;;) {
      const [rows] = await rawDb.query<RowDataPacket[]>(
        `SELECT ${key} id,${column} value FROM ${table} WHERE ${condition} ${cursor === undefined ? "" : "AND " + key + " > ?"} ORDER BY ${key} LIMIT 100`,
        cursor === undefined ? [] : [cursor]);
      if (!rows.length) break;
      for (const row of rows) {
        cursor = row.id;
        const original = audit && typeof row.value === "object" ? JSON.stringify(row.value) : String(row.value);
        const updated = audit ? JSON.stringify(await optimizeJson(JSON.parse(original))) : await optimize(original);
        if (updated === original || (audit && updated === JSON.stringify(JSON.parse(original)))) continue;
        const [result] = await rawDb.execute<import("mysql2/promise").ResultSetHeader>(
          `UPDATE ${table} SET ${column}=? WHERE ${key}=? AND BINARY ${column}=BINARY ?`, [updated, row.id, original]);
        changed += result.affectedRows;
      }
    }
  }
  const files = [...measured.values()];
  console.log(JSON.stringify({ changedRecords: changed, uniqueImages: files.length, smallerImages: files.filter(x => x.after < x.before).length,
    beforeBytes: files.reduce((sum,x)=>sum+x.before,0), afterBytes: files.reduce((sum,x)=>sum+x.after,0) }));
} finally { await rawDb.end(); }
