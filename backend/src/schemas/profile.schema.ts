import { z } from "zod";
export const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(160),
  phone: z
    .string()
    .trim()
    .regex(/^\+[1-9]\d{7,14}$/)
    .nullable()
    .optional(),
  whatsappPhone: z
    .string()
    .trim()
    .regex(/^\+[1-9]\d{7,14}$/)
    .nullable()
    .optional(),
  locale: z.enum(["en", "ar", "fr", "ur"]),
  notificationPreferences: z.object({
    whatsapp: z.boolean(), expiry: z.boolean(), ai: z.boolean(),
    services: z.boolean(), agents: z.boolean(),
  }).optional(),
  avatarData: z
    .string()
    .max(1400000)
    .nullable()
    .optional()
    .refine(
      (v) =>
        !v || /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v),
      "Use a PNG, JPEG, or WebP image.",
    ),
});
