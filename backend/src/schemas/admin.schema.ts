import { z } from "zod";
const id = z.coerce.number().int().positive();
export const idParams = z.object({ id });
export const listQuery = z.object({
  search: z.string().trim().max(100).optional().default(""),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});
export const createUser = z.object({
  fullName: z.string().trim().min(2).max(160),
  email: z.string().trim().toLowerCase().email(),
  phone: z
    .string()
    .trim()
    .regex(/^\+[1-9]\d{7,14}$/)
    .optional()
    .or(z.literal("")),
  role: z.enum(["agent", "accountant", "user"]),
  password: z
    .string()
    .min(12)
    .max(128)
    .regex(/[a-z]/)
    .regex(/[A-Z]/)
    .regex(/\d/)
    .regex(/[^A-Za-z0-9]/),
});
export const updateUser = z
  .object({
    status: z.enum(["active", "suspended"]).optional(),
    agentId: id.nullable().optional(),
  })
  .refine((v) => Object.keys(v).length > 0);
export const service = z.object({
  serviceId: id,
  price: z.coerce.number().min(0).max(999999999),
  currency: z.string().trim().length(3).toUpperCase().default("AED"),
  status: z.enum(["active", "inactive"]).default("active"),
});
export const ownService = z.object({
  name: z.string().trim().min(2).max(160),
  nameAr: z.string().trim().max(160).optional().or(z.literal("")),
  nameFr: z.string().trim().max(160).optional().or(z.literal("")),
  nameUr: z.string().trim().max(160).optional().or(z.literal("")),
  description: z.string().trim().max(500).optional().or(z.literal("")),
  imageData: z.string().max(1_500_000).nullable().optional().refine((value) => !value || /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(value), "Use a JPEG, PNG, or WebP image."),
  status: z.enum(["active", "inactive"]).default("active"),
});
export const updateOwnService = ownService
  .partial()
  .refine((v) => Object.keys(v).length > 0);
export const requestUpdate = z
  .object({
    status: z
      .enum(["pending", "in_progress", "review", "completed", "cancelled"])
      .optional(),
    agentId: id.nullable().optional(),
  })
  .refine((v) => Object.keys(v).length > 0);
export const createRequest = z.object({
  customerUserId: id,
  serviceId: id,
  subServiceId: id,
  agentId: id.nullable().optional(),
  notes: z.string().trim().max(1000).optional().or(z.literal("")),
});
export const agentAllocations = z.object({
  subServiceIds: z.array(id).max(500),
});
export const transaction = z.object({
  customerUserId: id.nullable().optional(),
  direction: z.enum(["income", "subtraction", "refund"]),
  paymentMethod: z.enum(["cash", "wallet", "gateway"]),
  amount: z.coerce.number().positive(),
  currency: z.string().trim().length(3).toUpperCase().default("AED"),
  reference: z.string().trim().max(160).optional().or(z.literal("")),
  description: z.string().trim().max(500).optional().or(z.literal("")),
});
export const documentType = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).optional().or(z.literal("")),
  requiresExpiry: z.boolean().default(true),
  acceptedMimeTypes: z.array(z.enum(["application/pdf", "image/jpeg", "image/png", "image/webp"])).min(1),
  active: z.boolean().default(true),
});
export const updateDocumentType = documentType.partial().refine((value) => Object.keys(value).length > 0);
