import { z } from "zod";
const id = z.coerce.number().int().positive();
const status = z.enum(["active", "suspended"]);
export const idParams = z.object({ id });
export const documentTypeSchema = z.object({
  organizationId: id.nullable().optional(),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).optional().or(z.literal("")),
  requiresExpiry: z.boolean().default(true),
  acceptedMimeTypes: z.array(z.enum(["application/pdf", "image/jpeg", "image/png", "image/webp"])).min(1),
  active: z.boolean().default(true),
});
export const updateDocumentTypeSchema = documentTypeSchema.partial().refine((value) => Object.keys(value).length > 0);
export const listQuery = z.object({
  search: z.string().trim().max(100).optional().default(""),
  status: z.string().optional(),
  role: z.string().optional(),
  organizationId: z.coerce.number().int().positive().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});
export const createAccountantSchema=z.object({organizationId:id.nullable().optional(),fullName:z.string().trim().min(2).max(160),email:z.string().trim().toLowerCase().email(),phone:z.string().trim().regex(/^\+[1-9]\d{7,14}$/).optional().or(z.literal("")),password:z.string().min(12).max(128).regex(/[a-z]/).regex(/[A-Z]/).regex(/\d/).regex(/[^A-Za-z0-9]/)});
export const createOrganizationSchema = z.object({
  name: z.string().trim().min(2).max(160),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .max(180),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email()
    .max(254)
    .optional()
    .or(z.literal("")),
  phone: z
    .string()
    .trim()
    .regex(/^\+[1-9]\d{7,14}$/)
    .optional()
    .or(z.literal("")),
  countryCode: z
    .string()
    .trim()
    .length(2)
    .toUpperCase()
    .optional()
    .or(z.literal("")),
  address: z.string().trim().max(500).optional().or(z.literal("")),
  adminName: z.string().trim().min(2).max(160),
  adminEmail: z.string().trim().toLowerCase().email().max(254),
  adminPassword: z
    .string()
    .min(12)
    .max(128)
    .regex(/[a-z]/)
    .regex(/[A-Z]/)
    .regex(/\d/)
    .regex(/[^A-Za-z0-9]/),
});
export const updateOrganizationSchema = z.object({
  name: z.string().trim().min(2).max(160).optional(),
  status: status.optional(),
  email: z.string().trim().toLowerCase().email().max(254).nullable().optional(),
  phone: z
    .string()
    .trim()
    .regex(/^\+[1-9]\d{7,14}$/)
    .nullable()
    .optional(),
  countryCode: z.string().trim().length(2).toUpperCase().nullable().optional(),
  address: z.string().trim().max(500).nullable().optional(),
});
export const updateUserSchema = z
  .object({
    status: z.enum(["active", "suspended"]).optional(),
    organizationId: id.nullable().optional(),
    role: z.enum(["admin", "agent", "accountant", "user"]).optional(),
  })
  .refine((v) => Object.keys(v).length > 0);
export const ownershipSchema = z.object({
  organizationId: id,
  agentId: id.nullable().optional(),
});
export const agentAllocationsSchema = z.object({
  subServiceIds: z.array(id).max(500),
});
export const serviceSchema = z.object({
  organizationId: id,
  name: z.string().trim().min(2).max(160),
  nameAr: z.string().trim().max(160).optional().or(z.literal("")),
  nameFr: z.string().trim().max(160).optional().or(z.literal("")),
  nameUr: z.string().trim().max(160).optional().or(z.literal("")),
  description: z.string().trim().max(500).optional().or(z.literal("")),
  imageData: z.string().max(1_500_000).nullable().optional().refine((value) => !value || /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(value), "Use a JPEG, PNG, or WebP image."),
  status: z.enum(["active", "inactive"]).default("active"),
});
export const updateServiceSchema = serviceSchema
  .partial()
  .refine((v) => Object.keys(v).length > 0);
const stepSchema = z.object({
  id: id.optional(),
  name: z.string().trim().min(2).max(180),
  description: z
    .string()
    .trim()
    .max(500)
    .nullable()
    .optional()
    .transform((value) => value ?? ""),
  governmentFee: z.coerce.number().min(0),
  companyFee: z.coerce.number().min(0),
  vat: z.coerce.number().min(0),
  totalPrice: z.coerce.number().min(0),
  currency: z.string().trim().length(3).toUpperCase().default("AED"),
  status: z.enum(["active", "inactive"]).default("active"),
  sortOrder: z.coerce.number().int().min(0).max(1000).default(0),
});
const subServiceSchema = z.object({
  id: id.optional(),
  name: z.string().trim().min(2).max(160),
  nameAr: z
    .string()
    .trim()
    .max(160)
    .nullable()
    .optional()
    .transform((value) => value ?? ""),
  nameFr: z
    .string()
    .trim()
    .max(160)
    .nullable()
    .optional()
    .transform((value) => value ?? ""),
  nameUr: z
    .string()
    .trim()
    .max(160)
    .nullable()
    .optional()
    .transform((value) => value ?? ""),
  description: z
    .string()
    .trim()
    .max(500)
    .nullable()
    .optional()
    .transform((value) => value ?? ""),
  imageData: z.string().max(1_500_000).nullable().optional().refine((value) => !value || /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(value), "Use a JPEG, PNG, or WebP image."),
  status: z.enum(["active", "inactive"]).default("active"),
  sortOrder: z.coerce.number().int().min(0).max(1000).default(0),
  requestFields: z.array(z.object({
    id: id.optional(),
    label: z.string().trim().min(2).max(160),
    fieldType: z.enum(["text", "select", "checkbox", "document"]),
    placeholder: z.preprocess(
      (value) => value == null ? "" : value,
      z.string().trim().max(255),
    ),
    options: z.array(z.string().trim().min(1).max(120)).max(100).default([]),
    documentTypeId: id.optional().nullable(),
    active: z.boolean().default(true),
    sortOrder: z.coerce.number().int().min(0).max(1000).default(0),
  })).max(100).default([]),
  steps: z.array(stepSchema).max(100),
});
export const serviceHierarchySchema = z.object({
  subServices: z.array(subServiceSchema).max(100),
});
export const settingsSchema = z.object({
  maintenanceMode: z.boolean(),
  allowPublicSignup: z.boolean(),
  defaultLanguage: z.enum(["en", "ar", "fr", "ur"]),
  supportEmail: z.string().email(),
});
export const gatewaySchema = z.object({
  enabled: z.boolean(),
  mode: z.enum(["test", "live"]),
  publishableKey: z.string().trim().max(255),
  secretKey: z.string().trim().max(500).optional(),
  webhookSecret: z.string().trim().max(500).optional(),
});
export const assistantSchema = z.object({
  message: z.string().trim().min(2).max(2000),
});
export const aiProviderSchema = z.object({
  enabled: z.boolean(),
  provider: z.enum(["openai", "gemini"]),
  model: z.string().trim().min(2).max(120),
  apiKey: z.string().trim().min(10).max(500).optional().or(z.literal("")),
  ttsProvider: z.enum(["default", "elevenlabs"]).default("default"),
  elevenLabsApiKey: z.string().trim().min(10).max(500).optional().or(z.literal("")),
  elevenLabsVoiceId: z.string().trim().max(160).optional().default(""),
  elevenLabsModel: z.string().trim().max(120).optional().default("eleven_multilingual_v2"),
});
export const restoreBackupSchema = z.object({
  confirmation: z.literal("RESTORE"),
});
export const transactionSchema = z.object({
  organizationId: id.nullable().optional(),
  customerUserId: id.nullable().optional(),
  direction: z.enum(["income", "subtraction", "refund"]),
  paymentMethod: z.enum(["cash", "wallet", "gateway"]),
  amount: z.coerce.number().positive().max(999999999),
  currency: z.string().trim().length(3).toUpperCase().default("AED"),
  reference: z.string().trim().max(160).optional().or(z.literal("")),
  description: z.string().trim().max(500).optional().or(z.literal("")),
});
