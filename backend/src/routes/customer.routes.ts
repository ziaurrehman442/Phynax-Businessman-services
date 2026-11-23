import type { FastifyInstance, FastifyRequest } from "fastify";
import { authenticate } from "../middleware/auth.middleware.js";
import { customerController as c } from "../controllers/customer.controller.js";
async function requireCustomer(req: FastifyRequest) {
  if (req.auth.role !== "user")
    throw Object.assign(new Error("Customer access required."), {
      statusCode: 403,
    });
}
export async function customerRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);
  app.addHook("preHandler", requireCustomer);
  app.get("/overview", c.overview);
  app.get("/services/catalog", c.catalog);
  app.get("/requests", c.requests);
  app.post("/requests", c.createRequest);
  app.get("/agents", c.agents);
  app.get("/documents", c.documents);
  app.get("/document-types", c.documentTypes);
  app.post("/documents", c.addDocument);
  app.put("/documents/:id/file", c.replaceDocumentFile);
  app.delete("/documents/:id", c.deleteDocument);
  app.patch("/documents/:id/expiry", c.updateDocumentExpiry);
  app.get("/transactions", c.transactions);
  app.post("/wallet/payment-intent", c.createWalletPayment);
  app.post("/wallet/confirm", c.confirmWalletPayment);
  app.get("/wallet/banks", c.bankAccounts);
  app.post("/wallet/bank-transfer", c.submitBankTransfer);
  app.get("/family-members", c.members);
  app.post("/family-members", c.createMember);
  app.put("/family-members/:id", c.updateMember);
  app.delete("/family-members/:id", c.deleteMember);
}
