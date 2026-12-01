import { migrateImages } from "../database/migrate-images.js";
import { rawDb } from "../database/pool.js";
try {
  console.log("Image records migrated:", await migrateImages());
} finally {
  await rawDb.end();
}
