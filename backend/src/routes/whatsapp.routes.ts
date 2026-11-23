import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { authenticate } from "../middleware/auth.middleware.js";
import * as service from "../services/whatsapp.service.js";
const id = z.object({ id: z.coerce.number().int().positive() });
const create = z.object({
  accountType: z.enum(["platform", "company", "agent"]),
  organizationId: z.coerce.number().int().positive().nullable().optional(),
  ownerUserId: z.coerce.number().int().positive().nullable().optional(),
  displayName: z.string().trim().min(2).max(160),
  autoReplyEnabled: z.boolean().default(false),
  knowledge: z.string().max(20000).optional().or(z.literal("")),
});
const config = create
  .pick({ displayName: true, autoReplyEnabled: true, knowledge: true })
  .partial();
const send = z
  .object({
    phone: z
      .string()
      .trim()
      .regex(/^\+[1-9]\d{7,14}$/),
    body: z.string().trim().max(4000).default(""),
    attachmentName: z.string().max(255).optional(),
    attachmentMime: z.string().max(120).optional(),
    attachmentData: z.string().max(30_000_000).optional(),
  })
  .refine(
    (value) => Boolean(value.body) || Boolean(value.attachmentData),
    "Message or attachment is required.",
  )
  .refine(
    (value) =>
      !value.attachmentData ||
      (Boolean(value.attachmentName) && Boolean(value.attachmentMime)),
    "Attachment metadata is required.",
  );
export async function whatsappRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);
  app.addHook("preHandler", async (req: FastifyRequest) => {
    if (
      !["super_admin", "admin", "agent", "accountant"].includes(req.auth.role)
    )
      throw Object.assign(new Error("WhatsApp workspace access required."), {
        statusCode: 403,
      });
  });
  app.get("/accounts", (req) => service.list(req.auth));
  app.post("/accounts", (req) =>
    service.create(req.auth, create.parse(req.body)),
  );
  app.patch("/accounts/:id", (req) =>
    service.configure(
      req.auth,
      id.parse(req.params).id,
      config.parse(req.body),
    ),
  );
  app.post("/accounts/:id/relink", (req) =>
    service.relink(req.auth, id.parse(req.params).id),
  );
  app.get("/accounts/:id/messages", (req) =>
    service.messages(req.auth, id.parse(req.params).id),
  );
  app.post("/accounts/:id/messages", { bodyLimit: 32 * 1024 * 1024 }, (req) => {
    const body = send.parse(req.body);
    return service.send(
      req.auth,
      id.parse(req.params).id,
      body.phone,
      body.body,
      body.attachmentData
        ? {
            name: body.attachmentName!,
            mime: body.attachmentMime!,
            data: body.attachmentData,
          }
        : undefined,
    );
  });
}
