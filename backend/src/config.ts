import "dotenv/config";
import { z } from "zod";

const schema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  APP_ORIGIN: z.string().url(),
  DB_HOST: z.string().min(1),
  DB_PORT: z.coerce.number().int().default(3306),
  DB_NAME: z.string().min(1),
  DB_USER: z.string().min(1),
  DB_PASSWORD: z.string(),
  JWT_ACCESS_SECRET: z.string().min(32),
  REFRESH_TOKEN_PEPPER: z.string().min(32),
  OTP_PEPPER: z.string().min(32),
  GOOGLE_CLIENT_ID: z.string().min(10).optional(),
  OTP_PROVIDER_URL: z.string().url().optional().or(z.literal("")),
  OTP_PROVIDER_TOKEN: z.string().optional(),
  ELEVENLABS_API_KEY: z.string().optional().default(""),
  ELEVENLABS_VOICE_ID: z.string().optional().default(""),
  ELEVENLABS_MODEL_ID: z.string().optional().default("eleven_multilingual_v2"),
});
export const config = schema.parse(process.env);
