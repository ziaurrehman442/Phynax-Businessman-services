import { afterEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  execute: vi.fn(),
  query: vi.fn(),
  send: vi.fn(),
}));
vi.mock("../src/database/pool.js", () => ({
  db: { execute: mocks.execute, query: mocks.query },
}));
vi.mock("../src/services/whatsapp.service.js", () => ({
  sendPlatformNotification: mocks.send,
}));
vi.mock("../src/services/realtime.service.js", () => ({
  publishToUsers: vi.fn(),
}));
import { processPendingWhatsappNotifications } from "../src/services/notification.service.js";
afterEach(() => {
  vi.resetAllMocks();
  vi.restoreAllMocks();
});
it.each(["missing_recipient", "disabled", "sender_offline", "sent"])(
  "classifies %s without logging a delivery error",
  async (outcome) => {
    const warn = vi.spyOn(console, "warn");
    mocks.query.mockResolvedValue([
      [{ notificationId: 12, userId: 1, title: "Test", message: "Test" }],
    ]);
    mocks.execute.mockResolvedValue([{ affectedRows: 1 }]);
    mocks.send.mockResolvedValue(outcome);
    await processPendingWhatsappNotifications();
    const [sql] = mocks.execute.mock.calls.at(-1)!;
    expect(sql).toContain(
      outcome === "sent"
        ? "status='sent'"
        : outcome === "sender_offline"
          ? "status='retry'"
          : "status='failed'",
    );
    expect(warn).not.toHaveBeenCalled();
  },
);
it("does not send a delivery claimed by another worker", async () => {
  mocks.query.mockResolvedValue([[{ notificationId: 12, userId: 1 }]]);
  mocks.execute.mockResolvedValue([{ affectedRows: 0 }]);
  await processPendingWhatsappNotifications();
  expect(mocks.send).not.toHaveBeenCalled();
});
