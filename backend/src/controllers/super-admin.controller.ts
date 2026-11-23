import type { FastifyReply, FastifyRequest } from "fastify";
import * as schema from "../schemas/super-admin.schema.js";
import * as service from "../services/super-admin.service.js";
export const superAdminController = {
  createAccountant:async(req:FastifyRequest,reply:FastifyReply)=>reply.code(201).send(await service.createPlatformAccountant(schema.createAccountantSchema.parse(req.body))),
  documentTypes: async (_req: FastifyRequest, reply: FastifyReply) => reply.send(await service.documentTypes()),
  createDocumentType: async (req: FastifyRequest, reply: FastifyReply) => reply.code(201).send(await service.createDocumentType(schema.documentTypeSchema.parse(req.body),req)),
  updateDocumentType: async (req: FastifyRequest, reply: FastifyReply) => reply.send(await service.updateDocumentType(schema.idParams.parse(req.params).id,schema.updateDocumentTypeSchema.parse(req.body),req)),
  overview: async (_req: FastifyRequest, reply: FastifyReply) =>
    reply.send(await service.overview()),
  organizations: async (req: FastifyRequest, reply: FastifyReply) =>
    reply.send(await service.organizations(schema.listQuery.parse(req.query))),
  createOrganization: async (req: FastifyRequest, reply: FastifyReply) =>
    reply
      .code(201)
      .send(
        await service.createOrganization(
          schema.createOrganizationSchema.parse(req.body),
          req,
        ),
      ),
  updateOrganization: async (req: FastifyRequest, reply: FastifyReply) => {
    const { id } = schema.idParams.parse(req.params);
    return reply.send(
      await service.updateOrganization(
        id,
        schema.updateOrganizationSchema.parse(req.body),
        req,
      ),
    );
  },
  users: async (req: FastifyRequest, reply: FastifyReply) =>
    reply.send(await service.users(schema.listQuery.parse(req.query))),
  updateUser: async (req: FastifyRequest, reply: FastifyReply) => {
    const { id } = schema.idParams.parse(req.params);
    return reply.send(
      await service.updateUser(
        id,
        schema.updateUserSchema.parse(req.body),
        req,
      ),
    );
  },
  assignOwnership: async (req: FastifyRequest, reply: FastifyReply) => {
    const { id } = schema.idParams.parse(req.params);
    return reply.send(
      await service.assignOwnership(
        id,
        schema.ownershipSchema.parse(req.body),
        req,
      ),
    );
  },
  agentServiceAllocations: async (req: FastifyRequest, reply: FastifyReply) => {
    const { id } = schema.idParams.parse(req.params);
    return reply.send(await service.agentServiceAllocations(id));
  },
  saveAgentServiceAllocations: async (req: FastifyRequest, reply: FastifyReply) => {
    const { id } = schema.idParams.parse(req.params);
    const { subServiceIds } = schema.agentAllocationsSchema.parse(req.body);
    return reply.send(await service.saveAgentServiceAllocations(id, subServiceIds, req));
  },
  services: async (_req: FastifyRequest, reply: FastifyReply) =>
    reply.send(await service.services()),
  createService: async (req: FastifyRequest, reply: FastifyReply) =>
    reply
      .code(201)
      .send(
        await service.createService(schema.serviceSchema.parse(req.body), req),
      ),
  updateService: async (req: FastifyRequest, reply: FastifyReply) => {
    const { id } = schema.idParams.parse(req.params);
    return reply.send(
      await service.updateService(
        id,
        schema.updateServiceSchema.parse(req.body),
        req,
      ),
    );
  },
  deleteService: async (req: FastifyRequest, reply: FastifyReply) => {
    const { id } = schema.idParams.parse(req.params);
    await service.deleteService(id, req);
    return reply.code(204).send();
  },
  serviceHierarchy: async (req: FastifyRequest, reply: FastifyReply) => {
    const { id } = schema.idParams.parse(req.params);
    return reply.send(await service.serviceHierarchy(id));
  },
  saveServiceHierarchy: async (req: FastifyRequest, reply: FastifyReply) => {
    const { id } = schema.idParams.parse(req.params);
    return reply.send(
      await service.saveServiceHierarchy(
        id,
        schema.serviceHierarchySchema.parse(req.body),
        req,
      ),
    );
  },
  audit: async (req: FastifyRequest, reply: FastifyReply) =>
    reply.send(await service.auditEvents(schema.listQuery.parse(req.query))),
  settings: async (_req: FastifyRequest, reply: FastifyReply) =>
    reply.send(await service.getSettings()),
  saveSettings: async (req: FastifyRequest, reply: FastifyReply) =>
    reply.send(
      await service.saveSettings(schema.settingsSchema.parse(req.body), req),
    ),
  analytics: async (_req: FastifyRequest, reply: FastifyReply) =>
    reply.send(await service.analytics()),
  transactions: async (req: FastifyRequest, reply: FastifyReply) =>
    reply.send(await service.transactions(schema.listQuery.parse(req.query))),
  createTransaction: async (req: FastifyRequest, reply: FastifyReply) =>
    reply
      .code(201)
      .send(
        await service.createTransaction(
          schema.transactionSchema.parse(req.body),
          req,
        ),
      ),
  notifications: async (req: FastifyRequest, reply: FastifyReply) =>
    reply.send(await service.notifications(req.auth.userId)),
  markNotification: async (req: FastifyRequest, reply: FastifyReply) => {
    const { id } = schema.idParams.parse(req.params);
    return reply.send(await service.markNotification(req.auth.userId, id));
  },
  gateway: async (_req: FastifyRequest, reply: FastifyReply) =>
    reply.send(await service.gateway()),
  saveGateway: async (req: FastifyRequest, reply: FastifyReply) =>
    reply.send(
      await service.saveGateway(schema.gatewaySchema.parse(req.body), req),
    ),
  bankAccounts: () => service.bankAccounts(),
  saveBankAccount: (req: FastifyRequest) => service.saveBankAccount(req.body as any, req),
  updateBankAccount: (req: FastifyRequest) => service.updateBankAccount(Number((req.params as any).id), req.body as any),
  bankTransfers: () => service.bankTransfers(),
  reviewBankTransfer: (req: FastifyRequest) => {
    const status = String((req.body as any)?.status);
    if (!['approved','declined'].includes(status)) throw Object.assign(new Error("Choose approve or decline."),{statusCode:400});
    return service.reviewBankTransfer(Number((req.params as any).id), status as 'approved'|'declined', (req.body as any)?.note, req);
  },
  backups: async (_req: FastifyRequest, reply: FastifyReply) =>
    reply.send(await service.backups()),
  createBackup: async (req: FastifyRequest, reply: FastifyReply) =>
    reply.code(201).send(await service.createBackup(req)),
  downloadBackup: async (req: FastifyRequest, reply: FastifyReply) => {
    const { id } = schema.idParams.parse(req.params);
    const backup = await service.downloadBackup(id);
    return reply
      .header(
        "content-type",
        backup.format === "zip" ? "application/zip" : "application/json",
      )
      .header(
        "content-disposition",
        `attachment; filename="${backup.filename || `phynxa-backup-${id}.${backup.format}`}"`,
      )
      .send(backup.snapshot);
  },
  restoreBackup: async (req: FastifyRequest, reply: FastifyReply) => {
    const { id } = schema.idParams.parse(req.params);
    const { confirmation } = schema.restoreBackupSchema.parse(req.body);
    reply.send(await service.restoreBackup(id, confirmation, req));
  },
  assistantHistory: async (req: FastifyRequest, reply: FastifyReply) =>
    reply.send(await service.assistantHistory(req.auth.userId)),
  assistantReply: async (req: FastifyRequest, reply: FastifyReply) =>
    reply.send(
      await service.assistantReply(
        req.auth.userId,
        schema.assistantSchema.parse(req.body).message,
      ),
    ),
  aiSettings: async (_req: FastifyRequest, reply: FastifyReply) =>
    reply.send(await service.aiSettings()),
  saveAiSettings: async (req: FastifyRequest, reply: FastifyReply) =>
    reply.send(await service.saveAiSettings(schema.aiProviderSchema.parse(req.body), req)),
};
