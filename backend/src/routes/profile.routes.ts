import type { FastifyInstance } from "fastify";
import { authenticate } from "../middleware/auth.middleware.js";
import { profileController } from "../controllers/profile.controller.js";
export async function profileRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);
  app.get("/", profileController.get);
  app.patch("/", { bodyLimit: 2 * 1024 * 1024 }, profileController.update);
}
