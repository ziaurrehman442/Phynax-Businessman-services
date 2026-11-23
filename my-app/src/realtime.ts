import { getAccessToken, realtimeUrl } from "./api";

export type RealtimeEvent = { type: string; data: Record<string, unknown> };
const listeners = new Set<(event: RealtimeEvent) => void>();
let socket: WebSocket | null = null;
let reconnectTimer: number | null = null;
let heartbeatTimer: number | null = null;
let closeTimer: number | null = null;

function connect() {
  const token = getAccessToken();
  if (
    !token ||
    socket?.readyState === WebSocket.OPEN ||
    socket?.readyState === WebSocket.CONNECTING
  )
    return;
  socket = new WebSocket(realtimeUrl());
  socket.addEventListener("open", () =>
    socket?.send(JSON.stringify({ type: "authenticate", token })),
  );
  socket.addEventListener("message", (message) => {
    try {
      const event = JSON.parse(String(message.data)) as RealtimeEvent;
      listeners.forEach((listener) => listener(event));
    } catch {
      // Ignore malformed server frames.
    }
  });
  socket.addEventListener("close", () => {
    socket = null;
    if (heartbeatTimer) window.clearInterval(heartbeatTimer);
    heartbeatTimer = null;
    if (listeners.size) reconnectTimer = window.setTimeout(connect, 1500);
  });
  heartbeatTimer = window.setInterval(() => {
    if (socket?.readyState === WebSocket.OPEN)
      socket.send(JSON.stringify({ type: "heartbeat" }));
  }, 20000);
}

export function subscribeRealtime(listener: (event: RealtimeEvent) => void) {
  listeners.add(listener);
  if (closeTimer) window.clearTimeout(closeTimer);
  closeTimer = null;
  if (reconnectTimer) window.clearTimeout(reconnectTimer);
  connect();
  return () => {
    listeners.delete(listener);
    if (!listeners.size)
      closeTimer = window.setTimeout(() => {
        if (listeners.size) return;
        if (reconnectTimer) window.clearTimeout(reconnectTimer);
        reconnectTimer = null;
        socket?.close(1000, "No subscribers");
        socket = null;
      }, 250);
  };
}
