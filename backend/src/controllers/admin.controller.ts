import type { FastifyReply, FastifyRequest } from "fastify";
import * as s from "../schemas/admin.schema.js";
import { serviceHierarchySchema } from "../schemas/super-admin.schema.js";
import * as service from "../services/admin.service.js";
const org = (req: FastifyRequest) => {
  if (!req.auth.organizationId)
    throw Object.assign(
      new Error("Your administrator account is not linked to a company."),
      { statusCode: 403 },
    );
  return req.auth.organizationId;
};
export const adminController = {
  overview: async (req: FastifyRequest, reply: FastifyReply) =>
    reply.send(await service.overview(org(req))),
  users: async (req: FastifyRequest, reply: FastifyReply) =>
    reply.send(
      await service.users(
        org(req),
        String((req.query as any).role || ""),
        s.listQuery.parse(req.query),
      ),
    ),
  createUser: async (req: FastifyRequest, reply: FastifyReply) =>
    reply
      .code(201)
      .send(
        await service.createUser(org(req), s.createUser.parse(req.body), req),
      ),
  updateUser: async (req: FastifyRequest, reply: FastifyReply) =>
    reply.send(
      await service.updateUser(
        org(req),
        s.idParams.parse(req.params).id,
        s.updateUser.parse(req.body),
        req,
      ),
    ),
  agentServiceAllocations: async (req: FastifyRequest, reply: FastifyReply) =>
    reply.send(
      await service.agentServiceAllocations(
        org(req),
        s.idParams.parse(req.params).id,
      ),
    ),
  saveAgentServiceAllocations: async (
    req: FastifyRequest,
    reply: FastifyReply,
  ) =>
    reply.send(
      await service.saveAgentServiceAllocations(
        org(req),
        s.idParams.parse(req.params).id,
        s.agentAllocations.parse(req.body).subServiceIds,
        req,
      ),
    ),
  services: async (req: FastifyRequest, reply: FastifyReply) =>
    reply.send(await service.services(org(req))),
  catalog: async (req: FastifyRequest, reply: FastifyReply) =>
    reply.send(await service.catalog(org(req))),
  saveService: async (req: FastifyRequest, reply: FastifyReply) =>
    reply.send(
      await service.saveService(org(req), s.service.parse(req.body), req),
    ),
  createService: async (req: FastifyRequest, reply: FastifyReply) =>
    reply
      .code(201)
      .send(
        await service.createOwnService(
          org(req),
          s.ownService.parse(req.body),
          req,
        ),
      ),
  updateService: async (req: FastifyRequest, reply: FastifyReply) =>
    reply.send(
      await service.updateOwnService(
        org(req),
        s.idParams.parse(req.params).id,
        s.updateOwnService.parse(req.body),
        req,
      ),
    ),
  deleteService: async (req: FastifyRequest, reply: FastifyReply) => {
    await service.deleteOwnService(
      org(req),
      s.idParams.parse(req.params).id,
      req,
    );
    return reply.code(204).send();
  },
  serviceHierarchy: async (req: FastifyRequest, reply: FastifyReply) =>
    reply.send(
      await service.ownServiceHierarchy(
        org(req),
        s.idParams.parse(req.params).id,
      ),
    ),
  saveServiceHierarchy: async (req: FastifyRequest, reply: FastifyReply) =>
    reply.send(
      await service.saveOwnServiceHierarchy(
        org(req),
        s.idParams.parse(req.params).id,
        serviceHierarchySchema.parse(req.body),
        req,
      ),
    ),
  requests: async (req: FastifyRequest, reply: FastifyReply) =>
    reply.send(await service.requests(org(req), s.listQuery.parse(req.query))),
  createRequest: async (req: FastifyRequest, reply: FastifyReply) =>
    reply
      .code(201)
      .send(
        await service.createRequest(
          org(req),
          s.createRequest.parse(req.body),
          req,
        ),
      ),
  updateRequest: async (req: FastifyRequest, reply: FastifyReply) =>
    reply.send(
      await service.updateRequest(
        org(req),
        s.idParams.parse(req.params).id,
        s.requestUpdate.parse(req.body),
        req,
      ),
    ),
  documents: async (req: FastifyRequest, reply: FastifyReply) =>
    reply.send(await service.documents(org(req), s.listQuery.parse(req.query))),
  documentTypes: async (req: FastifyRequest, reply: FastifyReply) => reply.send(await service.documentTypes(org(req))),
  createDocumentType: async (req: FastifyRequest, reply: FastifyReply) => reply.code(201).send(await service.createDocumentType(org(req), s.documentType.parse(req.body), req)),
  updateDocumentType: async (req: FastifyRequest, reply: FastifyReply) => reply.send(await service.updateDocumentType(org(req), s.idParams.parse(req.params).id, s.updateDocumentType.parse(req.body), req)),
  transactions: async (req: FastifyRequest, reply: FastifyReply) =>
    reply.send(
      await service.transactions(org(req), s.listQuery.parse(req.query)),
    ),
  createTransaction: async (req: FastifyRequest, reply: FastifyReply) =>
    reply
      .code(201)
      .send(
        await service.createTransaction(
          org(req),
          s.transaction.parse(req.body),
          req,
        ),
      ),
  settings: async (req: FastifyRequest, reply: FastifyReply) =>
    reply.send(await service.settings(org(req))),
  saveSettings: async (req: FastifyRequest, reply: FastifyReply) =>
    reply.send(await service.saveSettings(org(req), req.body as any, req)),
};
