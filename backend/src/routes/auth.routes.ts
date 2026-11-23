import type { FastifyInstance } from "fastify";
import { authController } from "../controllers/auth.controller.js";
export async function authRoutes(app: FastifyInstance) {
  const strict = {
    config: { rateLimit: { max: 10, timeWindow: "15 minutes" } },
  };
  app.post("/signup", strict, authController.signup);
  app.post("/login/password", strict, authController.passwordLogin);
  app.post("/login/otp/request", strict, authController.requestOtp);
  app.post("/login/otp/verify", strict, authController.verifyOtp);
  app.post("/login/google", strict, authController.googleLogin);
  app.post("/refresh", authController.refresh);
  app.post("/logout", authController.logout);
}
