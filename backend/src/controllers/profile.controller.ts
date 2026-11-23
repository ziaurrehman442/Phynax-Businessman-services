import type { FastifyReply, FastifyRequest } from "fastify";
import { updateProfileSchema } from "../schemas/profile.schema.js";
import * as profile from "../services/profile.service.js";
export const profileController = {
  get: async (req: FastifyRequest, reply: FastifyReply) =>
    reply.send(await profile.getProfile(req.auth.userId)),
  update: async (req: FastifyRequest, reply: FastifyReply) =>
    reply.send(
      await profile.updateProfile(
        req.auth.userId,
        updateProfileSchema.parse(req.body),
        req,
      ),
    ),
};
