import { z } from "zod";
const id = z.coerce.number().int().positive();
export const idParams = z.object({ id });
export const listQuery = z.object({
  search: z.string().trim().max(100).optional().default(""),
  page: z.coerce.number().int().min(1).optional().default(1),
});
export const stepStatus = z.object({
  status: z.enum(["pending", "in_progress", "completed", "skipped"]),
});
export const requestStatus = z.object({
  status: z.enum([
    "pending",
    "in_progress",
    "review",
    "completed",
    "cancelled",
  ]),
});
