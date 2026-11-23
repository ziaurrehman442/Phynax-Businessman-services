import type { FastifyReply, FastifyRequest } from "fastify";
import {
  googleSchema,
  otpRequestSchema,
  otpVerifySchema,
  passwordLoginSchema,
  signupSchema,
} from "../schemas/auth.schema.js";
import * as authService from "../services/auth.service.js";

/** HTTP adapter for authentication. Business logic stays in auth.service.ts. */
export const authController = {
  async signup(req: FastifyRequest, reply: FastifyReply) {
    return reply
      .code(201)
      .send(await authService.signup(signupSchema.parse(req.body), req, reply));
  },
  async passwordLogin(req: FastifyRequest, reply: FastifyReply) {
    return authService.passwordLogin(
      passwordLoginSchema.parse(req.body),
      req,
      reply,
    );
  },
  async requestOtp(req: FastifyRequest, reply: FastifyReply) {
    const { destination } = otpRequestSchema.parse(req.body);
    await authService.requestOtp(destination, req);
    return reply
      .code(202)
      .send({
        message: "If the account exists, a verification code has been sent.",
      });
  },
  async verifyOtp(req: FastifyRequest, reply: FastifyReply) {
    const d = otpVerifySchema.parse(req.body);
    return authService.verifyOtp(d.destination, d.code, req, reply);
  },
  async googleLogin(req: FastifyRequest, reply: FastifyReply) {
    return authService.googleLogin(
      googleSchema.parse(req.body).credential,
      req,
      reply,
    );
  },
  async refresh(req: FastifyRequest, reply: FastifyReply) {
    return authService.refresh(req.cookies.phynxa_refresh, req, reply);
  },
  async logout(req: FastifyRequest, reply: FastifyReply) {
    await authService.logout(req.cookies.phynxa_refresh, reply);
    return reply.code(204).send();
  },
};
