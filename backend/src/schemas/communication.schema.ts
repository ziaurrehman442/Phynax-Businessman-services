import { z } from "zod";

export const idParams = z.object({ id: z.coerce.number().int().positive() });
export const directSchema = z.object({ userId: z.number().int().positive() });
export const supportSchema = z.object({
  subject: z.string().trim().min(3).max(180),
  message: z.string().trim().min(1).max(5000),
  complaint: z.boolean().default(false),
});
export const messageSchema = z
  .object({
    body: z.string().trim().max(5000).optional().default(""),
    attachmentName: z.string().trim().max(255).optional(),
    attachmentMime: z
      .enum([
        "image/jpeg",
        "image/png",
        "image/webp",
        "image/gif",
        "video/mp4",
        "video/webm",
        "audio/mpeg",
        "audio/mp4",
        "audio/webm",
        "audio/wav",
        "application/pdf",
        "application/msword",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "application/vnd.ms-excel",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "text/plain",
      ])
      .optional(),
    attachmentData: z.string().max(11_000_000).optional(),
    extractedName: z.string().trim().max(180).optional(),
    ocrText: z.string().max(20000).optional(),
    documentNumber: z.string().trim().max(160).optional(),
    detectedExpiry: z.string().date().optional().or(z.literal("")),
  })
  .superRefine((value, ctx) => {
    if (!value.body && !value.attachmentData)
      ctx.addIssue({
        code: "custom",
        message: "A message or attachment is required.",
      });
    if (Boolean(value.attachmentData) !== Boolean(value.attachmentMime))
      ctx.addIssue({
        code: "custom",
        message: "Attachment data and type must be supplied together.",
      });
    if (
      value.attachmentData &&
      value.attachmentMime &&
      !value.attachmentData.startsWith(`data:${value.attachmentMime};base64,`)
    )
      ctx.addIssue({ code: "custom", message: "Invalid attachment data." });
  });
export const meetingSchema = z.object({
  title: z.string().trim().min(2).max(180),
  description: z.string().trim().max(1000).optional().nullable(),
  startsAt: z.string().datetime(),
  durationMinutes: z.number().int().min(10).max(480).default(30),
  participantIds: z.array(z.number().int().positive()).min(1).max(30),
  conversationId: z.number().int().positive().optional().nullable(),
  meetingUrl: z.string().url().max(500).optional().nullable(),
});
export const meetingStatusSchema = z.object({
  status: z.enum(["scheduled", "in_progress", "completed", "cancelled"]),
});
export const meetingResponseSchema = z.object({
  response: z.enum(["accepted", "declined"]),
});
