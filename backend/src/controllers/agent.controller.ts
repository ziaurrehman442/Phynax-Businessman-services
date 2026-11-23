import type { FastifyReply, FastifyRequest } from "fastify";
import * as s from "../schemas/agent.schema.js";
import * as service from "../services/agent.service.js";
export const agentController = {
  overview: (req: FastifyRequest) => service.overview(req.auth),
  clients: (req: FastifyRequest) => {
    const query = s.listQuery.parse(req.query);
    return service.clients(req.auth, query.search, query.page);
  },
  requests: (req: FastifyRequest) => {
    const query = s.listQuery.parse(req.query);
    return service.requests(req.auth, query.search, query.page);
  },
  documents: (req: FastifyRequest) => {
    const query = s.listQuery.parse(req.query);
    return service.documents(req.auth, query.search, query.page);
  },
  transactions: (req: FastifyRequest) => {
    const query = s.listQuery.parse(req.query);
    return service.transactions(req.auth, query.search, query.page);
  },
  request: (req: FastifyRequest) =>
    service.request(req.auth, s.idParams.parse(req.params).id),
  updateRequest: (req: FastifyRequest) =>
    service.updateRequest(
      req.auth,
      s.idParams.parse(req.params).id,
      s.requestStatus.parse(req.body).status,
    ),
  updateStep: (req: FastifyRequest, _reply: FastifyReply) => {
    const p = req.params as any;
    return service.updateStep(
      req.auth,
      Number(p.id),
      Number(p.stepId),
      s.stepStatus.parse(req.body).status,
    );
  },
};
