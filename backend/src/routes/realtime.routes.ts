import type { FastifyInstance } from "fastify";
import type { RawData } from "ws";
import {
  authenticateRealtimeToken,
  connectRealtime,
  disconnectRealtime,
  heartbeat,
} from "../services/realtime.service.js";

export async function realtimeRoutes(app: FastifyInstance) {
  app.get("/", { websocket: true }, (socket) => {
    let userId: number | null = null;
    const timer = setTimeout(
      () => socket.close(4401, "Authentication timeout"),
      5000,
    );
    socket.on("message", async (raw: RawData) => {
      try {
        const event = JSON.parse(raw.toString());
        if (!userId) {
          if (event.type !== "authenticate" || typeof event.token !== "string")
            throw new Error("Unauthorized");
          userId = await authenticateRealtimeToken(event.token);
          clearTimeout(timer);
          await connectRealtime(userId, socket);
          socket.send(
            JSON.stringify({ type: "authenticated", data: { userId } }),
          );
          return;
        }
        if (event.type === "heartbeat") await heartbeat(userId);
      } catch {
        socket.close(4401, "Unauthorized");
      }
    });
    socket.on("close", () => {
      clearTimeout(timer);
      if (userId) void disconnectRealtime(userId, socket);
    });
    socket.on("error", () => {
      if (userId) void disconnectRealtime(userId, socket);
    });
  });
}
