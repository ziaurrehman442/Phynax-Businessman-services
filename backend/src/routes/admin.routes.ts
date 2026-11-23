import type { FastifyInstance, FastifyRequest } from "fastify";
import { authenticate } from "../middleware/auth.middleware.js";
import { adminController as c } from "../controllers/admin.controller.js";
async function requireAdmin(req: FastifyRequest) {
  if (req.auth.role !== "admin")
    throw Object.assign(new Error("Company administrator access required."), {
      statusCode: 403,
    });
}
export async function adminRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);
  app.addHook("preHandler", requireAdmin);
  app.get("/overview", c.overview);
  app.get("/users", c.users);
  app.post("/users", c.createUser);
  app.patch("/users/:id", c.updateUser);
  app.get("/agents/:id/service-allocations", c.agentServiceAllocations);
  app.put("/agents/:id/service-allocations", c.saveAgentServiceAllocations);
  app.get("/services", c.services);
  app.get("/services/catalog", c.catalog);
  app.put("/services", c.saveService);
  app.post("/services", c.createService);
  app.patch("/services/:id", c.updateService);
  app.delete("/services/:id", c.deleteService);
  app.get("/services/:id/hierarchy", c.serviceHierarchy);
  app.put("/services/:id/hierarchy", c.saveServiceHierarchy);
  app.get("/requests", c.requests);
  app.post("/requests", c.createRequest);
  app.patch("/requests/:id", c.updateRequest);
  app.get("/documents", c.documents);
  app.get("/document-types", c.documentTypes);
  app.post("/document-types", c.createDocumentType);
  app.patch("/document-types/:id", c.updateDocumentType);
  app.get("/transactions", c.transactions);
  app.post("/transactions", c.createTransaction);
  app.get("/settings", c.settings);
  app.put("/settings", c.saveSettings);
}
