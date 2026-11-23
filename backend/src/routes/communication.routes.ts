import type { FastifyInstance } from "fastify";
import { authenticate } from "../middleware/auth.middleware.js";
import { communicationController as c } from "../controllers/communication.controller.js";

export async function communicationRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);
  app.get("/conversations", c.conversations);
  app.get("/contacts", c.contacts);
  app.post("/conversations/direct", c.direct);
  app.post("/conversations/support", c.support);
  app.get("/ai", c.aiHistory);
  app.post("/ai", { bodyLimit: 64 * 1024 * 1024 }, c.aiReply);
  app.get("/ai/conversations", c.aiConversations);
  app.post("/ai/conversations", c.createAiConversation);
  app.get("/ai/conversations/:id/messages", c.aiConversationMessages);
  app.post(
    "/ai/conversations/:id/messages",
    { bodyLimit: 64 * 1024 * 1024 },
    c.aiConversationReply,
  );
  app.delete("/ai/conversations/:id", c.deleteAiConversation);
  app.get("/conversations/:id/messages", c.messages);
  app.post(
    "/conversations/:id/messages",
    { bodyLimit: 64 * 1024 * 1024 },
    c.send,
  );
  app.patch("/conversations/:id/read", c.read);
  app.get("/notifications", c.notifications);
  app.patch("/notifications/read-all", c.readAllNotifications);
  app.patch("/notifications/:id/read", c.readNotification);
  app.get("/meetings", c.meetings);
  app.post("/meetings", c.createMeeting);
  app.patch("/meetings/:id/status", c.meetingStatus);
  app.patch("/meetings/:id/response", c.meetingResponse);
}
