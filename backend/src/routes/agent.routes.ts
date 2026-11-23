import type { FastifyInstance, FastifyRequest } from "fastify";
import { authenticate } from "../middleware/auth.middleware.js";
import { agentController as c } from "../controllers/agent.controller.js";
async function requireAgent(req: FastifyRequest) {
  if (req.auth.role !== "agent")
    throw Object.assign(new Error("Agent access required."), {
      statusCode: 403,
    });
}
export async function agentRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);
  app.addHook("preHandler", requireAgent);
  app.get("/overview", c.overview);
  app.get("/clients", c.clients);
  app.get("/requests", c.requests);
  app.get("/documents", c.documents);
  app.get("/transactions", c.transactions);
  app.get("/requests/:id", c.request);
  app.patch("/requests/:id", c.updateRequest);
  app.patch("/requests/:id/steps/:stepId", c.updateStep);
}
