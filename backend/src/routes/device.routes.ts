import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { authenticate } from "../middleware/auth.middleware.js";
import { registerDevice } from "../services/notification.service.js";

const deviceSchema = z.object({
  token: z.string().trim().min(20).max(255).startsWith("ExponentPushToken["),
  platform: z.enum(["android", "ios"]),
});

export async function deviceRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);
  app.post("/", (request) => {
    const body = deviceSchema.parse(request.body);
    return registerDevice(request.auth.userId, body.token, body.platform);
  });
}
