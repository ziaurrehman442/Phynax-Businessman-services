import { z } from "zod";
const email = z.string().trim().toLowerCase().email().max(254);
const phone = z
  .string()
  .trim()
  .regex(/^\+[1-9]\d{7,14}$/, "Use E.164 format, for example +9713123456789");
const password = z
  .string()
  .min(12)
  .max(128)
  .regex(/[a-z]/)
  .regex(/[A-Z]/)
  .regex(/\d/)
  .regex(
    /[^A-Za-z0-9]/,
    "Password needs uppercase, lowercase, number, and symbol",
  );
export const signupSchema = z.object({
  fullName: z.string().trim().min(2).max(160),
  email,
  phone,
  password,
});
export const passwordLoginSchema = z.object({
  email,
  password: z.string().min(1).max(128),
});
export const otpRequestSchema = z.object({
  destination: z.union([email, phone]),
});
export const otpVerifySchema = z.object({
  destination: z.union([email, phone]),
  code: z.string().regex(/^\d{6}$/),
});
export const googleSchema = z.object({
  credential: z.string().min(20).max(5000),
});
