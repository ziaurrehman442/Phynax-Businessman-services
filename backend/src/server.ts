import { buildApp } from "./app.js";
import { reconcileBotPurchases } from "./services/customer-bot.service.js";
import { config } from "./config.js";
import { fulfillPaidItems } from "./services/upmind.service.js";
import { releaseExpiredBuilderJobs } from "./services/website-builder.service.js";
import { processMeetingReminders } from "./services/meeting.service.js";
import { ensureDatabaseCapacity } from "./database/pool.js";
import { initializeWhatsapp,shutdownWhatsapp,processPendingWhatsappVoices,isRecoverableWhatsappRuntimeError } from "./services/whatsapp.service.js";
import { processDocumentExpiryReminders,processPendingWhatsappNotifications } from "./services/notification.service.js";
await ensureDatabaseCapacity();
const app = await buildApp();
process.on("unhandledRejection", (reason) => {
  if (isRecoverableWhatsappRuntimeError(reason)) {
    app.log.warn({ err: reason }, "Recovered a WhatsApp Web browser timeout");
    return;
  }
  app.log.error({ err: reason }, "Unhandled promise rejection");
});
await app.listen({ port: config.PORT, host: "0.0.0.0" });
const webServiceTimer=setInterval(()=>void fulfillPaidItems().catch(error=>app.log.error(error)),15000);
const botPaymentTimer=setInterval(()=>void reconcileBotPurchases().catch(error=>app.log.error(error)),60000);
const builderRecoveryTimer=setInterval(()=>void releaseExpiredBuilderJobs().catch(error=>app.log.error(error)),60000);
void initializeWhatsapp().catch(error=>app.log.error(error));
const whatsappVoiceRecoveryTimer=setInterval(()=>void processPendingWhatsappVoices().catch(error=>app.log.error(error)),60_000);
setTimeout(()=>void processPendingWhatsappVoices().catch(error=>app.log.error(error)),15_000);
const whatsappNotificationTimer=setInterval(()=>void processPendingWhatsappNotifications().catch(error=>app.log.error(error)),60_000);
setTimeout(()=>void processPendingWhatsappNotifications().catch(error=>app.log.error(error)),20_000);
const reminderTimer = setInterval(
  () => void processMeetingReminders().catch((error) => app.log.error(error)),
  30_000,
);
void processMeetingReminders().catch((error) => app.log.error(error));
const documentReminderTimer = setInterval(
  () => void processDocumentExpiryReminders().catch((error) => app.log.error(error)),
  30 * 60_000,
);
void processDocumentExpiryReminders().catch((error) => app.log.error(error));
for (const signal of ["SIGINT", "SIGTERM"] as const)
  process.on(signal, async () => {
    clearInterval(reminderTimer);
    clearInterval(webServiceTimer);
    clearInterval(botPaymentTimer);
    clearInterval(builderRecoveryTimer);
    clearInterval(documentReminderTimer);
    clearInterval(whatsappVoiceRecoveryTimer);
    clearInterval(whatsappNotificationTimer);
    await shutdownWhatsapp();
    await app.close();
    process.exit(0);
  });
