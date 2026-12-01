import { messageImageRoutes } from "./routes/message-images.routes.js";
import Fastify from "fastify";
import cookie from "@fastify/cookie";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import websocket from "@fastify/websocket";
import { config } from "./config.js";
import { authRoutes } from "./routes/auth.routes.js";
import { superAdminRoutes } from "./routes/super-admin.routes.js";
import { profileRoutes } from "./routes/profile.routes.js";
import { registerErrorHandler } from "./middleware/error.middleware.js";
import { communicationRoutes } from "./routes/communication.routes.js";
import { realtimeRoutes } from "./routes/realtime.routes.js";
import { deviceRoutes } from "./routes/device.routes.js";
import { adminRoutes } from "./routes/admin.routes.js";
import { agentRoutes } from "./routes/agent.routes.js";
import { customerRoutes } from "./routes/customer.routes.js";
import { webServicesRoutes,websitePreviewRoutes } from "./routes/web-services.routes.js";
import { accountingRoutes } from "./routes/accounting.routes.js";
import { customerBotRoutes } from "./routes/customer-bot.routes.js";
import { whatsappRoutes } from "./routes/whatsapp.routes.js";
export async function buildApp() {
  const app = Fastify({
    logger: {
      redact: [
        "req.headers.authorization",
        "req.headers.cookie",
        "res.headers.set-cookie",
        "body.password",
        "body.credential",
        "body.code",
      ],
    },
    trustProxy: config.NODE_ENV === "production",
    bodyLimit: 64 * 1024 * 1024,
  });
  await app.register(helmet, { contentSecurityPolicy: false });
  await app.register(cors, {
    origin: config.APP_ORIGIN,
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
  });
  await app.register(cookie);
  await app.register(rateLimit, { max: 240, timeWindow: "1 minute" });
  await app.register(websocket);
  app.get("/health", () => ({ status: "ok", service: "phynxa-api" }));
  await app.register(messageImageRoutes);
  await app.register(authRoutes, { prefix: "/api/auth" });
  await app.register(profileRoutes, { prefix: "/api/profile" });
  await app.register(superAdminRoutes, { prefix: "/api/super-admin" });
  await app.register(adminRoutes, { prefix: "/api/admin" });
  await app.register(agentRoutes, { prefix: "/api/agent" });
  await app.register(customerRoutes, { prefix: "/api/customer" });
  await app.register(webServicesRoutes, { prefix: "/api/web-services" });
  await app.register(websitePreviewRoutes, { prefix: "/api/web-services" });
  await app.register(accountingRoutes, { prefix: "/api/accounting" });
  await app.register(customerBotRoutes,{prefix:"/api/customer-bot"});
  await app.register(whatsappRoutes, { prefix: "/api/whatsapp" });
  await app.register(communicationRoutes, { prefix: "/api/communications" });
  await app.register(deviceRoutes, { prefix: "/api/devices" });
  await app.register(realtimeRoutes, { prefix: "/api/realtime" });
  registerErrorHandler(app);
  return app;
}
