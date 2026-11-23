import type { FastifyReply, FastifyRequest } from "fastify";
import {
  createRequest as requestSchema,
  document,
  documentFile,
  documentExpiry,
  member,
  memberParams,
} from "../schemas/customer.schema.js";
import * as service from "../services/customer.service.js";
export const customerController = {
  overview: (req: FastifyRequest) => service.overview(req.auth.userId),
  catalog: (req: FastifyRequest) => service.catalog(req.auth.userId),
  requests: (req: FastifyRequest) => service.requests(req.auth.userId),
  createRequest: async (req: FastifyRequest, reply: FastifyReply) =>
    reply
      .code(201)
      .send(await service.createRequest(req, requestSchema.parse(req.body))),
  agents: (req: FastifyRequest) => service.agents(req.auth.userId),
  documents: (req: FastifyRequest) => service.documents(req.auth.userId),
  documentTypes: (req: FastifyRequest) => service.documentTypes(req.auth.userId),
  addDocument: async (req: FastifyRequest, reply: FastifyReply) =>
    reply
      .code(201)
      .send(
        await service.addDocument(req.auth.userId, document.parse(req.body)),
      ),
  replaceDocumentFile: async (req: FastifyRequest, reply: FastifyReply) => {
    const id = Number((req.params as { id: string }).id);
    if (!Number.isInteger(id) || id < 1)
      throw Object.assign(new Error("Invalid document id."), { statusCode: 400 });
    return reply.send(await service.replaceDocumentFile(req.auth.userId, id, documentFile.parse(req.body)));
  },
  deleteDocument: async (req: FastifyRequest, reply: FastifyReply) => {
    const id = Number((req.params as { id: string }).id);
    if (!Number.isInteger(id) || id < 1)
      throw Object.assign(new Error("Invalid document id."), { statusCode: 400 });
    return reply.send(await service.deleteDocument(req.auth.userId, id));
  },
  updateDocumentExpiry: async (req: FastifyRequest, reply: FastifyReply) => {
    const id = Number((req.params as { id: string }).id);
    if (!Number.isInteger(id) || id < 1)
      throw Object.assign(new Error("Invalid document id."), { statusCode: 400 });
    const data = documentExpiry.parse(req.body);
    return reply.send(await service.updateDocumentExpiry(req.auth.userId, id, data.expiresAt));
  },
  transactions: (req: FastifyRequest) => service.transactions(req.auth.userId),
  createWalletPayment: (req: FastifyRequest) => {
    const amount = Number((req.body as { amount?: number })?.amount);
    if (!Number.isFinite(amount) || amount < 10 || amount > 50000)
      throw Object.assign(new Error("Enter an amount between AED 10 and AED 50,000."), { statusCode: 400 });
    return service.createWalletPayment(req.auth.userId, amount);
  },
  confirmWalletPayment: (req: FastifyRequest) => {
    const paymentIntentId = String((req.body as { paymentIntentId?: string })?.paymentIntentId || "");
    if (!paymentIntentId.startsWith("pi_"))
      throw Object.assign(new Error("Invalid Stripe payment."), { statusCode: 400 });
    return service.confirmWalletPayment(req.auth.userId, paymentIntentId);
  },
  bankAccounts: () => service.bankAccounts(),
  submitBankTransfer: (req: FastifyRequest) => {
    const data = req.body as any;
    const amount = Number(data?.amount);
    if (!Number.isFinite(amount) || amount < 10 || amount > 50000) throw Object.assign(new Error("Enter an amount between AED 10 and AED 50,000."), { statusCode: 400 });
    if (!Number.isInteger(Number(data?.bankAccountId))) throw Object.assign(new Error("Choose a bank account."), { statusCode: 400 });
    return service.submitBankTransfer(req.auth.userId, { ...data, amount, bankAccountId:Number(data.bankAccountId) });
  },
  members: (req: FastifyRequest) => service.members(req.auth.userId),
  createMember: async (req: FastifyRequest, reply: FastifyReply) =>
    reply
      .code(201)
      .send(
        await service.saveMember(req.auth.userId, null, member.parse(req.body)),
      ),
  updateMember: (req: FastifyRequest) =>
    service.saveMember(
      req.auth.userId,
      memberParams.parse(req.params).id,
      member.parse(req.body),
    ),
  deleteMember: async (req: FastifyRequest, reply: FastifyReply) => {
    await service.deleteMember(
      req.auth.userId,
      memberParams.parse(req.params).id,
    );
    return reply.code(204).send();
  },
};
