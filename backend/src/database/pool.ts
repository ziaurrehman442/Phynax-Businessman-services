import { withImageReads } from "./image-reads.js";
import mysql from "mysql2/promise";
import { config } from "../config.js";
export const rawDb = mysql.createPool({
  host: config.DB_HOST,
  port: config.DB_PORT,
  database: config.DB_NAME,
  user: config.DB_USER,
  password: config.DB_PASSWORD,
  connectionLimit: 10,
  waitForConnections: true,
  queueLimit: 50,
  decimalNumbers: true,
  charset: "utf8mb4",
  timezone: "Z",
  enableKeepAlive: true,
});

export const db = withImageReads(rawDb);

export async function ensureDatabaseCapacity() {
  const connection = await mysql.createConnection({
    host: config.DB_HOST,
    port: config.DB_PORT,
    database: config.DB_NAME,
    user: config.DB_USER,
    password: config.DB_PASSWORD,
  });
  try {
    const [rows] = await connection.query<mysql.RowDataPacket[]>(
      "SELECT @@global.max_allowed_packet AS capacity",
    );
    if (Number(rows[0]?.capacity) < 67108864)
      await connection.query("SET GLOBAL max_allowed_packet=67108864");
  } finally {
    await connection.end();
  }
}
