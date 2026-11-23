import type { FastifyInstance } from "fastify";
import {
  authenticate,
  requireSuperAdmin,
} from "../middleware/auth.middleware.js";
import { superAdminController as c } from "../controllers/super-admin.controller.js";
export async function superAdminRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);
  app.addHook("preHandler", requireSuperAdmin);
  app.get("/overview", c.overview);
  app.get("/document-types", c.documentTypes);
  app.post("/document-types", c.createDocumentType);
  app.patch("/document-types/:id", c.updateDocumentType);
  app.get("/analytics", c.analytics);
  app.get("/transactions", c.transactions);
  app.post("/transactions", c.createTransaction);
  app.get("/organizations", c.organizations);
  app.post("/organizations", c.createOrganization);
  app.patch("/organizations/:id", c.updateOrganization);
  app.get("/users", c.users);
  app.post("/accountants", c.createAccountant);
  app.patch("/users/:id", c.updateUser);
  app.put("/users/:id/ownership", c.assignOwnership);
  app.get("/agents/:id/service-allocations", c.agentServiceAllocations);
  app.put("/agents/:id/service-allocations", c.saveAgentServiceAllocations);
  app.get("/services", c.services);
  app.post("/services", c.createService);
  app.patch("/services/:id", c.updateService);
  app.delete("/services/:id", c.deleteService);
  app.get("/services/:id/hierarchy", c.serviceHierarchy);
  app.put("/services/:id/hierarchy", c.saveServiceHierarchy);
  app.get("/audit", c.audit);
  app.get("/settings", c.settings);
  app.put("/settings", c.saveSettings);
  app.get("/notifications", c.notifications);
  app.patch("/notifications/:id/read", c.markNotification);
  app.get("/gateway", c.gateway);
  app.put("/gateway", c.saveGateway);
  app.get("/bank-accounts", c.bankAccounts);
  app.post("/bank-accounts", c.saveBankAccount);
  app.patch("/bank-accounts/:id", c.updateBankAccount);
  app.get("/bank-transfers", c.bankTransfers);
  app.patch("/bank-transfers/:id", c.reviewBankTransfer);
  app.get("/backups", c.backups);
  app.post("/backups", c.createBackup);
  app.get("/backups/:id/download", c.downloadBackup);
  app.post("/backups/:id/restore", c.restoreBackup);
  app.get("/assistant", c.assistantHistory);
  app.post("/assistant", c.assistantReply);
  app.get("/ai-settings", c.aiSettings);
  app.put("/ai-settings", c.saveAiSettings);
}
