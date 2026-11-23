import type { FastifyReply, FastifyRequest } from "fastify";
import * as communication from "../services/communication.service.js";
import * as meetings from "../services/meeting.service.js";
import * as notifications from "../services/notification.service.js";
import {
  directSchema,
  idParams,
  meetingResponseSchema,
  meetingSchema,
  meetingStatusSchema,
  messageSchema,
  supportSchema,
} from "../schemas/communication.schema.js";

export const communicationController = {
  conversations: (req: FastifyRequest) =>
    communication.listConversations(req.auth),
  contacts: (req: FastifyRequest) => communication.listContacts(req.auth),
  direct: (req: FastifyRequest) =>
    communication.ensureDirect(req.auth, directSchema.parse(req.body).userId),
  support: (req: FastifyRequest) => {
    const body = supportSchema.parse(req.body);
    return communication.createSupport(
      req.auth,
      body.subject,
      body.message,
      body.complaint,
    );
  },
  aiHistory: (req: FastifyRequest) => communication.aiHistory(req.auth),
  aiReply: (req: FastifyRequest) => {
    const body = messageSchema.parse(req.body);
    return communication.aiReply(req, body.body, body);
  },
  aiConversations: (req: FastifyRequest) =>
    communication.aiConversations(req.auth),
  createAiConversation: (req: FastifyRequest) =>
    communication.createAiConversation(req.auth),
  aiConversationMessages: (req: FastifyRequest) =>
    communication.aiConversationMessages(
      req.auth,
      idParams.parse(req.params).id,
    ),
  aiConversationReply: (req: FastifyRequest) => {
    const body = messageSchema.parse(req.body);
    return communication.aiConversationReply(
      req,
      idParams.parse(req.params).id,
      body.body,
      body,
    );
  },
  deleteAiConversation: async (req: FastifyRequest, reply: FastifyReply) => {
    await communication.deleteAiConversation(
      req.auth,
      idParams.parse(req.params).id,
    );
    return reply.code(204).send();
  },
  messages: (req: FastifyRequest) =>
    communication.messages(req.auth, idParams.parse(req.params).id),
  send: (req: FastifyRequest) =>
    communication.sendMessage(
      req.auth,
      idParams.parse(req.params).id,
      messageSchema.parse(req.body),
    ),
  read: (req: FastifyRequest) =>
    communication.markConversationRead(req.auth, idParams.parse(req.params).id),
  notifications: (req: FastifyRequest) =>
    notifications.listNotifications(req.auth.userId),
  readNotification: (req: FastifyRequest) =>
    notifications.readNotification(
      req.auth.userId,
      idParams.parse(req.params).id,
    ),
  readAllNotifications: (req: FastifyRequest) =>
    notifications.readAllNotifications(req.auth.userId),
  meetings: (req: FastifyRequest) => meetings.listMeetings(req.auth),
  createMeeting: (req: FastifyRequest) =>
    meetings.createMeeting(req.auth, meetingSchema.parse(req.body)),
  meetingStatus: (req: FastifyRequest) =>
    meetings.updateMeetingStatus(
      req.auth,
      idParams.parse(req.params).id,
      meetingStatusSchema.parse(req.body).status,
    ),
  meetingResponse: (req: FastifyRequest) =>
    meetings.respondMeeting(
      req.auth,
      idParams.parse(req.params).id,
      meetingResponseSchema.parse(req.body).response,
    ),
};
