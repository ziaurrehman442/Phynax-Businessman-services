import type { FieldPacket, Pool, PoolConnection } from "mysql2/promise";
import { auditImages, imageColumns, loadImage } from "./images.js";

// Use original MySQL field metadata so joins and aliases keep their normal API shape.
export function withImageReads<T extends Pool | PoolConnection>(connection: T): T {
  return new Proxy(connection, {
    get(target, key) {
      if (key === "getConnection" && "getConnection" in target)
        return async () => withImageReads(await target.getConnection());
      const method = Reflect.get(target, key);
      if (key !== "query" && key !== "execute")
        return typeof method === "function" ? method.bind(target) : method;
      return async (...args: unknown[]) => {
        if (typeof method !== "function") throw new TypeError("Invalid database method");
        const result = await method.apply(target, args);
        const [rows, fields] = result;
        if (!Array.isArray(rows) || !fields) return result;
        for (const field of fields as FieldPacket[]) {
          const audit = field.orgTable === "audit_events" && field.orgName === "metadata";
          if (!audit && imageColumns[field.orgTable] !== field.orgName) continue;
          for (const row of rows) {
            const value = row[field.name];
            if (audit && typeof value === "string") {
              if (value.includes("disk-image:")) row[field.name] = JSON.stringify(await auditImages(JSON.parse(value), true));
            } else {
              row[field.name] = audit ? await auditImages(value, true) : await loadImage(value);
            }
          }
        }
        return result;
      };
    },
  });
}
