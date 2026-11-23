import { z } from "zod";
const id = z.coerce.number().int().positive();
export const createRequest = z.object({
  serviceId: id,
  subServiceId: id,
  memberId: id.optional().nullable(),
  notes: z.string().trim().max(1000).optional().or(z.literal("")),
  fieldValues: z.array(z.object({
    fieldId: id,
    value: z.string().max(5000).optional().or(z.literal("")),
    documentId: id.optional().nullable(),
  })).max(100).default([]),
});
export const member = z.object({
  fullName: z.string().trim().min(2).max(160),
  relationshipRole: z.string().trim().min(2).max(80),
  dateOfBirth: z.string().date().optional().nullable().or(z.literal("")),
  gender: z.string().trim().max(40).optional().or(z.literal("")),
  nationality: z.string().trim().max(80).optional().or(z.literal("")),
  identityNumber: z.string().trim().max(120).optional().or(z.literal("")),
  phone: z
    .string()
    .trim()
    .regex(/^\+[1-9]\d{7,14}$/)
    .optional()
    .or(z.literal("")),
  email: z.string().trim().email().optional().or(z.literal("")),
  avatarData: z.string().max(2_000_000).optional().nullable(),
  dashboardAccess: z.boolean().default(false),
});
export const memberParams = z.object({
  id: z.coerce.number().int().positive(),
});
export const document = z.object({
  requestId: id.optional().nullable(),
  documentTypeId: id,
  memberId: id.optional().nullable(),
  name: z.string().trim().min(2).max(180),
  documentNumber: z.string().trim().max(160).optional().or(z.literal("")),
  notes: z.string().trim().max(1000).optional().or(z.literal("")),
  extractedName: z.string().trim().max(180).optional().or(z.literal("")),
  ocrText: z.string().max(20000).optional().or(z.literal("")),
  nameMismatchConfirmed: z.boolean().default(false),
  originalName: z.string().trim().min(1).max(255),
  mimeType: z.enum([
    "application/pdf",
    "image/jpeg",
    "image/png",
    "image/webp",
  ]),
  fileData: z
    .string()
    .max(11_500_000)
    .refine(
      (value) =>
        /^data:(application\/pdf|image\/(jpeg|png|webp));base64,[A-Za-z0-9+/=]+$/.test(
          value,
        ),
      "Invalid document data.",
    ),
  expiresAt: z.string().date().optional().nullable().or(z.literal("")),
});
export const documentExpiry = z.object({
  expiresAt: z.string().date().nullable(),
});
export const documentFile = z.object({
  originalName: z.string().trim().min(1).max(255),
  mimeType: z.enum(["application/pdf", "image/jpeg", "image/png", "image/webp"]),
  fileData: z.string().max(11_500_000).refine(
    (value) => /^data:(application\/pdf|image\/(jpeg|png|webp));base64,[A-Za-z0-9+/=]+$/.test(value),
    "Invalid document data.",
  ),
  expiresAt: z.string().date().optional().nullable().or(z.literal("")),
});
