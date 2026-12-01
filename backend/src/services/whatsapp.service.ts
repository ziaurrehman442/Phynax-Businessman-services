import { attachmentUrl } from "../routes/message-images.routes.js";
import { storeImage } from "../database/images.js";
import QRCode from "qrcode";
import whatsapp from "whatsapp-web.js";
import ffmpegPath from "ffmpeg-static";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { readFile, rm, unlink, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";
import type { RowDataPacket, ResultSetHeader } from "mysql2/promise";
import type { FastifyRequest } from "fastify";
import { db, rawDb } from "../database/pool.js";
import { publishToUsers } from "./realtime.service.js";
import { createNotifications } from "./notification.service.js";
import { respond as customerBotReply } from "./customer-bot.service.js";
import { createWhatsappAiReply } from "./whatsapp-ai.service.js";
import { transcribeCustomerVoice } from "./ai-agent.service.js";
import { synthesizeCustomerReply } from "./ai-agent.service.js";
const { Client, LocalAuth, MessageMedia } = whatsapp;
function windowsSafeLocalAuth(options: ConstructorParameters<typeof LocalAuth>[0]) {
  const strategy = new LocalAuth(options);
  const originalLogout = strategy.logout.bind(strategy);
  strategy.logout = async () => {
    try {
      await originalLogout();
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      if (!/EBUSY|EPERM|resource busy|lockfile/i.test(detail)) throw error;
      // WhatsApp Web still owns Chromium's lockfile on Windows. The live page
      // has already logged out and will issue a new QR; deleting the profile
      // here would crash the API and is unnecessary.
    }
  };
  return strategy;
}
type Auth = FastifyRequest["auth"];
type State = "INITIALIZING" | "SCAN_QR" | "CONNECTED" | "DISCONNECTED";
const clients = new Map<number, InstanceType<typeof Client>>();
const intentionalStops = new Set<number>();
const activeVoiceWorkers = new Set<number>();
const startingClients = new Set<number>();
const notifiedConnectionState = new Map<number, "connected" | "disconnected">();
const logoutRecoveries = new Set<number>();
const liveMessageSince = new Map<number, number>();
const execFileAsync=promisify(execFile);
const whatsappAuthPath = resolve(dirname(fileURLToPath(import.meta.url)), "../..", ".whatsapp-auth");
function errorMessage(error: unknown, fallback = "WhatsApp Web could not start.") {
  if (error instanceof Error && error.message?.trim()) return error.message.trim().slice(0, 500);
  if (typeof error === "string" && error.trim()) return error.trim().slice(0, 500);
  try {
    const serialized = JSON.stringify(error);
    if (serialized && serialized !== "{}") return serialized.slice(0, 500);
  } catch {}
  return fallback;
}
function publicWhatsappError(error: string | null) {
  if (!error) return null;
  if (error === "LOGOUT") return "WhatsApp was logged out from the linked phone. Generate a QR code to connect it again.";
  if (/browser is already running|userDataDir|could not be terminated|no running instance of the task/i.test(error))
    return null;
  if (/ERR_(?:CONNECTION_)?TIMED_OUT/i.test(error))
    return "The browser timed out connecting to WhatsApp Web. Generate a new QR code to try again.";
  if (/ERR_NETWORK_CHANGED|ERR_INTERNET_DISCONNECTED|web\.whatsapp\.com/i.test(error))
    return null;
  if (/Target closed|Session closed|Protocol error|Execution context was destroyed/i.test(error))
    return "The WhatsApp connection restarted. Please generate a new QR code if it does not reconnect.";
  return error.slice(0, 500);
}
export function isRecoverableWhatsappRuntimeError(error: unknown) {
  const detail = error instanceof Error ? `${error.name}: ${error.message}\n${error.stack || ""}` : String(error);
  return /whatsapp-web\.js|Client\.inject|WaitTask|puppeteer-core/i.test(detail) && /Waiting failed|TimeoutError|Target closed|Session closed|Execution context was destroyed/i.test(detail);
}
async function whatsappVoiceMedia(dataUrl:string){
  const executable=typeof ffmpegPath==="string"?ffmpegPath:(ffmpegPath as unknown as{default?:string}).default;
  if(!executable)throw new Error("The audio converter is not available on this server.");
  const id=randomUUID(),mime=dataUrl.match(/^data:([^;,]+)/)?.[1]||"audio/wav",input=join(tmpdir(),`phynxa-${id}.${mime.includes("mpeg")?"mp3":"wav"}`),output=join(tmpdir(),`phynxa-${id}.ogg`);
  try{await writeFile(input,Buffer.from(dataUrl.split(",",2)[1]||"","base64"));await execFileAsync(executable,["-y","-i",input,"-vn","-map_metadata","-1","-c:a","libopus","-ac","1","-ar","16000","-b:a","16k","-vbr","on","-application","voip","-compression_level","10","-frame_duration","20","-avoid_negative_ts","make_zero","-fflags","+bitexact","-f","ogg",output],{timeout:30_000});const encoded=(await readFile(output)).toString("base64");return{media:new MessageMedia("audio/ogg; codecs=opus",encoded,"Phynxa AI voice.ogg"),dataUrl:`data:audio/ogg; codecs=opus;base64,${encoded}`}}finally{await Promise.all([unlink(input).catch(()=>undefined),unlink(output).catch(()=>undefined)])}
}
async function deliverWhatsappVoice(client:InstanceType<typeof Client>,account:any,data:{phone:string;name?:string;userId?:number;dataUrl:string},attempt=0):Promise<void>{
  const base64=data.dataUrl.split(",",2)[1]||"",media=()=>new MessageMedia("audio/ogg; codecs=opus",base64,"Phynxa AI voice.ogg");
  try{await client.sendMessage(`${normalizePhone(data.phone).slice(1)}@c.us`,media(),{sendAudioAsVoice:true});await store(account,{phone:data.phone,name:data.name,userId:data.userId,direction:"outgoing",senderType:"ai",body:"",messageType:"audio",attachmentName:"Phynxa AI voice.ogg",attachmentMime:"audio/ogg; codecs=opus",attachmentData:data.dataUrl})}
  catch(error){if(attempt<3){console.warn(`WhatsApp voice delivery retry ${attempt+1}`,error);setTimeout(()=>void deliverWhatsappVoice(client,account,data,attempt+1),3000*(attempt+1));return}try{await client.sendMessage(`${normalizePhone(data.phone).slice(1)}@c.us`,media(),{sendMediaAsDocument:true,caption:"Phynxa AI voice reply"});await store(account,{phone:data.phone,name:data.name,userId:data.userId,direction:"outgoing",senderType:"ai",body:"",messageType:"audio",attachmentName:"Phynxa AI voice.ogg",attachmentMime:"audio/ogg; codecs=opus",attachmentData:data.dataUrl})}catch(finalError){console.error("WhatsApp voice delivery failed after retries",finalError)}}
}
function remoteFromMessageId(value:unknown){return String(value||"").match(/^(?:true|false)_([^_]+)_/)?.[1]||null}
async function enqueueVoice(account:any,textMessageId:number,data:{phone:string;chatId?:string;name?:string;userId?:number;reply:string}){let chatId=data.chatId||null;if(!chatId){const[recent]=await db.query<RowDataPacket[]>("SELECT wa_message_id FROM whatsapp_messages WHERE account_id=? AND contact_phone=? AND direction='incoming' AND wa_message_id IS NOT NULL ORDER BY id DESC LIMIT 1",[account.id,data.phone]);chatId=remoteFromMessageId(recent[0]?.wa_message_id)}await db.execute("INSERT INTO whatsapp_voice_jobs SET account_id=?,text_message_id=?,contact_phone=?,chat_id=?,contact_name=?,matched_user_id=?,reply_text=?,status='pending',next_attempt_at=UTC_TIMESTAMP(6) ON DUPLICATE KEY UPDATE chat_id=COALESCE(VALUES(chat_id),chat_id),status=IF(status='failed','retry',status),next_attempt_at=IF(status='failed',UTC_TIMESTAMP(6),next_attempt_at)",[account.id,textMessageId,data.phone,chatId,data.name||null,data.userId||null,data.reply])}
async function processVoiceJobs(client:InstanceType<typeof Client>,account:any){
  const accountId=Number(account.id);
  if(activeVoiceWorkers.has(accountId))return;
  activeVoiceWorkers.add(accountId);
  try{
    const[jobs]=await db.query<RowDataPacket[]>("SELECT * FROM whatsapp_voice_jobs WHERE account_id=? AND status IN ('pending','retry') AND attempts<10 AND created_at>=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 5 MINUTE) AND (next_attempt_at IS NULL OR next_attempt_at<=UTC_TIMESTAMP(6)) ORDER BY id LIMIT 5",[account.id]);
    for(const job of jobs){const[claim]=await db.execute<ResultSetHeader>("UPDATE whatsapp_voice_jobs SET status='processing',attempts=attempts+1 WHERE id=? AND status IN ('pending','retry')",[job.id]);if(!claim.affectedRows)continue;try{const voice=await synthesizeCustomerReply(String(job.reply_text));const converted=await whatsappVoiceMedia(voice.attachmentData);const base64=converted.dataUrl.split(",",2)[1]||"",target=String(job.chat_id||`${normalizePhone(String(job.contact_phone)).slice(1)}@c.us`);try{await client.sendMessage(target,converted.media,{sendAudioAsVoice:true})}catch(nativeError){console.warn("Native WhatsApp voice upload failed; retrying as playable audio",nativeError);await client.sendMessage(target,new MessageMedia("audio/ogg; codecs=opus",base64,"Phynxa AI voice.ogg"))}await store(account,{phone:job.contact_phone,name:job.contact_name,userId:job.matched_user_id,direction:"outgoing",senderType:"ai",body:"",messageType:"audio",attachmentName:"Phynxa AI voice.ogg",attachmentMime:"audio/ogg; codecs=opus",attachmentData:converted.dataUrl});await db.execute("UPDATE whatsapp_voice_jobs SET status='sent',sent_at=UTC_TIMESTAMP(6),last_error=NULL WHERE id=?",[job.id])}catch(error){const detail=error instanceof Error?error.message:String(error);await db.execute("UPDATE whatsapp_voice_jobs SET status=IF(attempts>=10,'failed','retry'),last_error=?,next_attempt_at=DATE_ADD(UTC_TIMESTAMP(6),INTERVAL 30 SECOND) WHERE id=?",[detail.slice(0,2000),job.id]);console.error("WhatsApp voice job failed",job.id,detail)}}
  }finally{activeVoiceWorkers.delete(accountId)}
}
async function recoverMissingVoiceReplies(client:InstanceType<typeof Client>,account:any){
  const[missing]=await db.query<RowDataPacket[]>(`SELECT t.id,t.contact_phone phone,t.contact_name name,t.matched_user_id userId,t.body
    FROM whatsapp_messages t
    WHERE t.account_id=? AND t.direction='outgoing' AND t.sender_type='ai' AND t.message_type='text' AND t.body<>''
      AND t.id=(SELECT MAX(x.id) FROM whatsapp_messages x WHERE x.account_id=t.account_id AND x.contact_phone=t.contact_phone AND x.direction='outgoing' AND x.sender_type='ai' AND x.message_type='text')
      AND t.created_at>=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 5 MINUTE)
      AND NOT EXISTS(SELECT 1 FROM whatsapp_messages v WHERE v.account_id=t.account_id AND v.contact_phone=t.contact_phone AND v.direction='outgoing' AND v.sender_type='ai' AND v.message_type='audio' AND v.id>t.id)`,[account.id]);
  for(const item of missing)await enqueueVoice(account,Number(item.id),{phone:String(item.phone),name:item.name,userId:item.userId?Number(item.userId):undefined,reply:String(item.body)});
  await processVoiceJobs(client,account);
}
function normalizePhone(value: string) {
  const digits = value.replace(/\D/g, "");
  return digits ? `+${digits}` : "";
}
async function recipients(account: any) {
  if (account.account_type === "platform") {
    const [r] = await db.query<RowDataPacket[]>(
      "SELECT id FROM users WHERE role IN ('super_admin','accountant') AND organization_id IS NULL AND status='active'",
    );
    return r.map((x) => Number(x.id));
  }
  if (["agent","customer_bot"].includes(account.account_type)) return [Number(account.owner_user_id)];
  const [r] = await db.query<RowDataPacket[]>(
    "SELECT id FROM users WHERE organization_id=? AND role IN ('admin','accountant') AND status='active'",
    [account.organization_id],
  );
  return r.map((x) => Number(x.id));
}
async function notifyConnectionEvent(account: any, state: "connected" | "disconnected", detail?: string) {
  const accountId = Number(account.id);
  if (notifiedConnectionState.get(accountId) === state) return;
  notifiedConnectionState.set(accountId, state);
  if(account.account_type==="customer_bot"){
    await createNotifications([Number(account.owner_user_id)],"system","AI agent WhatsApp "+state,state==="connected"?"Your business assistant is connected.":"Open AI Agent to reconnect your number.","AI Agent");
    return;
  }
  const targetUsers = new Set(await recipients(account));
  const [portalAdmins] = await db.query<RowDataPacket[]>(
    `SELECT id FROM users
      WHERE status='active' AND deleted_at IS NULL
        AND (role='super_admin' OR (organization_id=? AND role IN ('admin','accountant')))`,
    [account.organization_id || null],
  );
  portalAdmins.forEach((user) => targetUsers.add(Number(user.id)));
  if (!targetUsers.size) return;
  const label = String(account.display_name || account.displayName || "WhatsApp account");
  const phone = normalizePhone(String(account.phone_e164 || account.phone || ""));
  await createNotifications(
    [...targetUsers],
    "system",
    state === "connected" ? "WhatsApp connected" : "WhatsApp logged out",
    state === "connected"
      ? `${label}${phone ? ` (${phone})` : ""} is connected and ready to receive messages.`
      : `${label}${phone ? ` (${phone})` : ""} was disconnected${detail === "LOGOUT" ? " from the linked mobile device" : ""}. Open WhatsApp automation to reconnect it.`,
    "WhatsApp automation",
  );
}
async function update(
  account: any,
  status: State,
  qr: string | null = null,
  error: string | null = null,
) {
  const safeError = publicWhatsappError(error);
  await db.execute(
    "UPDATE whatsapp_accounts SET status=?,qr_data=?,last_error=? WHERE id=?",
    [status, await storeImage(qr, "whatsapp-qr"), safeError, account.id],
  );
  publishToUsers(await recipients(account), {
    type: "whatsapp.status",
    data: { accountId: account.id, status, qrData: qr, lastError: safeError },
  });
}
async function store(account: any, data: any) {
  const storedAttachment = await storeImage(data.attachmentData, "whatsapp");
  const [result] = await db.execute<ResultSetHeader>(
    `INSERT IGNORE INTO whatsapp_messages(account_id,wa_message_id,contact_phone,contact_name,matched_user_id,direction,sender_type,body,message_type,attachment_name,attachment_mime,attachment_data,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,COALESCE(?,UTC_TIMESTAMP(6)))`,
    [
      account.id,
      data.messageId || null,
      data.phone,
      data.name || null,
      data.userId || null,
      data.direction,
      data.senderType,
      data.body,
      data.messageType || "text",
      data.attachmentName || null,
      data.attachmentMime || null,
      storedAttachment,
      data.createdAt ? new Date(data.createdAt) : null,
    ],
  );
  if (!result.affectedRows) {
    const [existing] = await db.query<RowDataPacket[]>(
      "SELECT id,created_at createdAt FROM whatsapp_messages WHERE account_id=? AND wa_message_id=? LIMIT 1",
      [account.id, data.messageId || null],
    );
    return { id: existing[0]?.id || 0, accountId: account.id, ...data, attachmentData: await attachmentUrl(storedAttachment, "whatsapp"), createdAt: existing[0]?.createdAt || new Date().toISOString() };
  }
  const message = {
    id: result.insertId,
    accountId: account.id,
    ...data,
    attachmentData: await attachmentUrl(storedAttachment, "whatsapp"),
    createdAt: data.createdAt || new Date().toISOString(),
  };
  publishToUsers(await recipients(account), {
    type: "whatsapp.message",
    data: message,
  });
  return message;
}
async function canonicalMessagePhone(client: InstanceType<typeof Client>, chatId: string) {
  const raw = normalizePhone(chatId.split("@")[0] || "");
  if (!chatId.endsWith("@lid")) return raw;
  const identities = await client.getContactLidAndPhone([chatId]).catch(() => []);
  if (identities[0]?.pn) return normalizePhone(String(identities[0].pn).split("@")[0] || "");
  const contact:any = await client.getContactById(chatId).catch(() => null);
  const contactPhone = contact?.phoneNumber?._serialized || contact?.phoneNumber?.user;
  if (contactPhone) return normalizePhone(String(contactPhone).split("@")[0] || "");
  const formatted = await contact?.getFormattedNumber?.().catch(() => "");
  // An unresolved LID is not a callable phone number and must never reach UI.
  return formatted ? normalizePhone(String(formatted)) : "";
}
async function replaceStoredLid(accountId:number, lidPhone:string, realPhone:string) {
  if (!lidPhone || !realPhone || lidPhone === realPhone) return;
  const [existingUsers] = await db.query<RowDataPacket[]>("SELECT id FROM users WHERE phone_e164=? AND deleted_at IS NULL LIMIT 1", [realPhone]);
  const [lidUsers] = await db.query<RowDataPacket[]>("SELECT id FROM users WHERE phone_e164=? AND deleted_at IS NULL", [lidPhone]);
  await db.execute("UPDATE whatsapp_messages SET contact_phone=? WHERE account_id=? AND contact_phone=?", [realPhone, accountId, lidPhone]);
  if (existingUsers[0]) {
    const lidUserIds = lidUsers.map((user) => Number(user.id)).filter(Boolean);
    if (lidUserIds.length) {
      await db.query(
        `UPDATE whatsapp_messages SET matched_user_id=?
          WHERE account_id=? AND contact_phone=? AND (matched_user_id IS NULL OR matched_user_id IN (?))`,
        [existingUsers[0].id, accountId, realPhone, lidUserIds],
      );
    } else {
      await db.execute("UPDATE whatsapp_messages SET matched_user_id=COALESCE(matched_user_id,?) WHERE account_id=? AND contact_phone=?", [existingUsers[0].id, accountId, realPhone]);
    }
  }
  await db.execute("UPDATE whatsapp_voice_jobs SET contact_phone=?,matched_user_id=COALESCE(?,matched_user_id) WHERE account_id=? AND contact_phone=?", [realPhone, existingUsers[0]?.id || null, accountId, lidPhone]);
  const [realState] = await db.query<RowDataPacket[]>("SELECT 1 FROM whatsapp_conversation_states WHERE account_id=? AND contact_phone=? LIMIT 1", [accountId, realPhone]);
  if (realState.length) await db.execute("DELETE FROM whatsapp_conversation_states WHERE account_id=? AND contact_phone=?", [accountId, lidPhone]);
  else await db.execute("UPDATE whatsapp_conversation_states SET contact_phone=? WHERE account_id=? AND contact_phone=?", [realPhone, accountId, lidPhone]);
  if (existingUsers[0]) await db.execute("UPDATE whatsapp_conversation_states SET matched_user_id=? WHERE account_id=? AND contact_phone=?", [existingUsers[0].id, accountId, realPhone]);
  // Only repair the profile when the real number is not already owned. When it
  // is owned, WhatsApp messages are linked to that existing user above.
  if (!existingUsers[0]) await db.execute("UPDATE users SET phone_e164=? WHERE phone_e164=?", [realPhone, lidPhone]);
}
async function persistWhatsappMessage(client: InstanceType<typeof Client>, account: any, msg: any, senderType: "customer"|"manual"|"ai" = msg.fromMe ? "manual" : "customer") {
  if (msg.isStatus) return null;
  const chatId = String(msg.fromMe ? msg.to : msg.from);
  if (!chatId || chatId.endsWith("@g.us") || chatId.endsWith("@broadcast")) return null;
  const rawPhone = normalizePhone(chatId.split("@")[0] || "");
  const phone = await canonicalMessagePhone(client, chatId);
  if (!phone) return null;
  if (chatId.endsWith("@lid") && phone !== rawPhone) await replaceStoredLid(Number(account.id), rawPhone, phone);
  const contact = msg.fromMe
    ? await client.getContactById(chatId).catch(() => null)
    : await msg.getContact().catch(() => null);
  const media = msg.hasMedia ? await msg.downloadMedia().catch(() => null) : null;
  const messageType = msg.type === "ptt" || msg.type === "audio" ? "audio" : msg.type === "image" ? "image" : msg.type === "video" ? "video" : media ? "document" : "text";
  const body = String(msg.body || (messageType === "audio" ? "[Voice message]" : media ? `[${messageType}]` : "")).trim();
  if (!body && !media) return null;
  const [users] = await db.query<RowDataPacket[]>("SELECT id,full_name fullName FROM users WHERE phone_e164=? AND status='active' AND deleted_at IS NULL LIMIT 1", [phone]);
  const user = users[0];
  return store(account, {
    messageId: msg.id?._serialized,
    phone,
    name: user?.fullName || contact?.pushname || contact?.name || phone,
    userId: user?.id,
    direction: msg.fromMe ? "outgoing" : "incoming",
    senderType,
    body,
    messageType,
    attachmentName: media?.filename || (media ? `WhatsApp ${messageType}` : undefined),
    attachmentMime: media?.mimetype,
    attachmentData: media ? `data:${media.mimetype};base64,${media.data}` : undefined,
    createdAt: msg.timestamp ? new Date(Number(msg.timestamp) * 1000).toISOString() : undefined,
  });
}
async function synchronizeWhatsappHistory(client: InstanceType<typeof Client>, account: any) {
  try {
    const chats = (await client.getChats()).filter((chat:any) => !chat.isGroup && !String(chat.id?._serialized || "").endsWith("@broadcast"));
    for (const chat of chats) {
      const history = await chat.fetchMessages({ limit: 200 }).catch(() => []);
      for (const message of history) await persistWhatsappMessage(client, account, message);
    }
  } catch (error) {
    console.warn("WhatsApp history synchronization failed", errorMessage(error));
  }
}
async function boot(account: any, attempt = 0) {
  const accountId = Number(account.id);
  if (clients.has(accountId) || startingClients.has(accountId)) return;
  startingClients.add(accountId);
  try {
    await update(account, "INITIALIZING");
  } catch (error) {
    startingClients.delete(accountId);
    throw error;
  }
  const customerBot = account.account_type === "customer_bot";
  const authStrategy = windowsSafeLocalAuth({
    clientId: account.session_key, dataPath: whatsappAuthPath, rmMaxRetries: 12,
  });
  const client = new Client({
    authTimeoutMs: 0,
    authStrategy,
    puppeteer: {
      headless: true,
      timeout: customerBot ? 60_000 : 0,
      protocolTimeout: customerBot ? 90_000 : 0,
      args: ["--no-sandbox", "--disable-setuid-sandbox"],
    },
  });
  if (customerBot) {
    const afterBrowserInitialized = authStrategy.afterBrowserInitialized.bind(authStrategy);
    authStrategy.afterBrowserInitialized = async () => {
      await afterBrowserInitialized();
      await client.pupPage!.setBypassServiceWorker(true);
      await client.pupPage!.setCacheEnabled(false);
    };
  }
  clients.set(Number(account.id), client);
  async function recoverLoggedOutSession() {
    if (logoutRecoveries.has(accountId)) return;
    logoutRecoveries.add(accountId);
    try {
      await new Promise((resolve) => setTimeout(resolve, 1200));
      intentionalStops.add(accountId);
      clients.delete(accountId);
      startingClients.delete(accountId);
      await client.destroy().catch(() => undefined);
      await new Promise((resolve) => setTimeout(resolve, 1200));
      const sessionKey = String(account.session_key || "");
      if (/^[-_\w]+$/i.test(sessionKey))
        await rm(resolve(whatsappAuthPath, `session-${sessionKey}`), { recursive:true, force:true, maxRetries:12, retryDelay:500 }).catch(() => undefined);
      intentionalStops.delete(accountId);
      await update(account, "INITIALIZING", null, null);
      setTimeout(() => void boot(account), 1500);
    } finally {
      logoutRecoveries.delete(accountId);
    }
  }
  let watchLoginPage = true;
  // A cached WhatsApp login page can stay on its spinner without firing qr or ready.
  // Retry the page once without its service worker, keeping the device session intact.
  const awaitingPairing = () => watchLoginPage && clients.get(accountId) === client && startingClients.has(accountId);
  const retryLogin = customerBot ? setTimeout(async () => {
    const page = client.pupPage;
    if (!awaitingPairing() || !page || !page.url().startsWith("https://web.whatsapp.com/")) return;
    try {
      if (await page.evaluate(() => document.readyState) !== "complete") return;
      if (awaitingPairing()) await page.reload({waitUntil:"domcontentloaded", timeout:30_000});
    } catch (error) {
      if (awaitingPairing()) console.warn("WhatsApp login refresh failed", accountId, errorMessage(error));
    }
  }, 45_000) : undefined;
  const deadline = customerBot ? setTimeout(() => {
    if (clients.get(accountId) === client && startingClients.has(accountId))
      void startupFailed(new Error("WhatsApp did not finish starting. Select Connect WhatsApp to retry."));
  }, 120_000) : undefined;
  function stopStartupTimers() {
    clearTimeout(retryLogin);
    clearTimeout(deadline);
  }
  let lastPageQr = "";
  async function publishQr(qr: string, fromPage = false) {
    const data = await QRCode.toDataURL(qr, { width: 320, margin: 2 });
    if (clients.get(accountId) !== client || (fromPage && !watchLoginPage)) return;
    startingClients.delete(accountId);
    await update(account, "SCAN_QR", data);
    stopStartupTimers();
  }
  async function readLoginPageQr() {
    if (!watchLoginPage || clients.get(accountId) !== client) return;
    try {
      // The phone-camera login page can render its QR before loading
      // WAWebSocketModel, which the library needs to emit its own qr event.
      const qr = await client.pupPage?.evaluate(() => {
        if (location.origin !== "https://web.whatsapp.com") return null;
        const canvas = document.querySelector("[data-ref] canvas");
        return canvas?.getClientRects().length
          ? canvas.closest("[data-ref]")?.getAttribute("data-ref")
          : null;
      });
      if (qr && qr !== lastPageQr) {
        await publishQr(qr, true);
        lastPageQr = qr;
      }
    } catch (error) {
      if (watchLoginPage && clients.get(accountId) === client && !/Execution context was destroyed|Target closed|Session closed|detached Frame/i.test(errorMessage(error)))
        console.warn("Could not read the WhatsApp login QR", errorMessage(error));
    }
    if (watchLoginPage && clients.get(accountId) === client)
      setTimeout(() => void readLoginPageQr(), 1000);
  }
  void readLoginPageQr();
  client.on("qr", async (qr) => {
    watchLoginPage = false;
    await publishQr(qr);
  });
  client.on("authenticated", () => { watchLoginPage = false; });
  client.on("ready", async () => {
    watchLoginPage = false;
    if (clients.get(accountId) !== client) return;
    startingClients.delete(accountId);
    stopStartupTimers();
    liveMessageSince.set(accountId, Date.now());
    const number = normalizePhone(client.info?.wid?.user || "");
    await db.execute("UPDATE whatsapp_accounts SET phone_e164=? WHERE id=?", [
      number || null,
      account.id,
    ]);
    await update(account, "CONNECTED");
    void notifyConnectionEvent({ ...account, phone_e164: number || account.phone_e164 }, "connected");
    if(account.account_type!=="customer_bot") void synchronizeWhatsappHistory(client, account);
  });
  client.on("disconnected", async (reason) => {
    watchLoginPage = false;
    if (clients.get(accountId) !== client) return;
    startingClients.delete(accountId);
    const disconnectReason = String(reason || "DISCONNECTED");
    if (disconnectReason !== "LOGOUT") clients.delete(accountId);
    if (intentionalStops.has(accountId)) return;
    await update(account, "DISCONNECTED", null, disconnectReason.slice(0, 500));
    void notifyConnectionEvent(account, "disconnected", disconnectReason);
    if (disconnectReason === "LOGOUT") void recoverLoggedOutSession();
  });
  client.on("auth_failure", async (reason) => {
    watchLoginPage = false;
    if (clients.get(accountId) !== client) return;
    startingClients.delete(accountId);
    await update(account, "DISCONNECTED", null, String(reason).slice(0, 500));
    void notifyConnectionEvent(account, "disconnected", "AUTH_FAILURE");
  });
  client.on("message_create", async (msg) => {
    if (!msg.fromMe || account.account_type==="customer_bot") return;
    try {
      await persistWhatsappMessage(client, account, msg, "manual");
    } catch (error) {
      console.warn("WhatsApp outgoing message synchronization failed", errorMessage(error));
    }
  });
  client.on("message", async (msg) => {
    try {
      if (msg.fromMe || msg.isStatus || msg.from.endsWith("@g.us")) return;
      // WhatsApp emits empty protocol/encryption events during initial sync.
      // They are not customer messages and must never become "[text]" or
      // trigger an AI reply to an old contact.
      if (!String(msg.body || "").trim() && !msg.hasMedia) return;
      if(account.account_type==="customer_bot"){
        if(!msg.from.endsWith("@c.us")&&!msg.from.endsWith("@lid"))return;
        if(Number(msg.timestamp||0)*1000 < (liveMessageSince.get(accountId)||Date.now())-2000)return;
        const question=String(msg.body||"").trim();
        if(!question || question.length>4000)return;
        await customerBotReply({channel:"whatsapp",owner:Number(account.owner_user_id),conversation:msg.from,request:msg.id._serialized,question},async reply=>{
          if(reply.text)await client.sendMessage(msg.from,reply.text);
          if(reply.audio){
            try{
              const converted=await whatsappVoiceMedia(reply.audio);
              await client.sendMessage(msg.from,converted.media,{sendAudioAsVoice:true});
            }catch(error){
              if(!reply.text)throw error;
              console.warn("Customer bot voice delivery failed after text delivery",accountId);
            }
          }
        });
        return;
      }
      const rawPhone = normalizePhone(msg.from.split("@")[0] || "");
      const phone = await canonicalMessagePhone(client, msg.from);
      if (!phone) return;
      if (msg.from.endsWith("@lid") && phone !== rawPhone) await replaceStoredLid(Number(account.id), rawPhone, phone);
      const contact = await msg.getContact();
      const media = msg.hasMedia ? await msg.downloadMedia() : null;
      const messageType = msg.type === "ptt" || msg.type === "audio" ? "audio" : msg.type === "image" ? "image" : msg.type === "video" ? "video" : media ? "document" : "text";
      const attachmentData = media ? `data:${media.mimetype};base64,${media.data}` : undefined;
      const attachmentName = media?.filename || `WhatsApp ${messageType}`;
      let incomingBody=String(msg.body||"").trim();
      if(messageType==="audio"&&attachmentData){
        try{incomingBody=await transcribeCustomerVoice(attachmentData,String(media?.mimetype||"audio/ogg"))}
        catch(error){console.warn("WhatsApp voice transcription failed",errorMessage(error))}
      }
      const [userRows] = await db.query<RowDataPacket[]>(
        "SELECT id,full_name fullName,organization_id organizationId FROM users WHERE phone_e164=? AND status='active' AND deleted_at IS NULL LIMIT 1",
        [phone],
      );
      const user = userRows[0];
      const textMessage=await store(account, {
        messageId: msg.id._serialized,
        phone,
        name: contact.pushname || contact.name || phone,
        userId: user?.id,
        direction: "incoming",
        senderType: "customer",
        body: incomingBody || (messageType === "audio" ? "[Voice message]" : `[${messageType}]`),
        messageType,
        attachmentName,
        attachmentMime: media?.mimetype,
        attachmentData,
      });
      const messageTime = Number(msg.timestamp || 0) * 1000;
      const connectedAt = liveMessageSince.get(accountId) || Date.now();
      // Catch-up messages received while WhatsApp was disconnected are stored
      // and displayed, but only messages arriving live may trigger the AI.
      if (!messageTime || messageTime < connectedAt - 2_000) return;
      const [settings] = await db.query<RowDataPacket[]>(
        "SELECT auto_reply_enabled,knowledge_text,display_name FROM whatsapp_accounts WHERE id=?",
        [account.id],
      );
      const current = settings[0];
      if (!current?.auto_reply_enabled) return;
      const chat = await msg.getChat();
      await chat.sendStateTyping();
      const reply = await createWhatsappAiReply({
        accountId: Number(account.id),
        phone,
        userId: user?.id ? Number(user.id) : undefined,
        message: incomingBody,
        name: user?.fullName || contact.pushname,
        known: Boolean(user),
        knowledge: current.knowledge_text,
        company: current.display_name,
        attachment: attachmentData ? { attachmentName, attachmentMime: media?.mimetype, attachmentData } : undefined,
      });
      const sentReply = await client.sendMessage(msg.from, reply);
      await store(account, {
        messageId: sentReply.id?._serialized,
        phone,
        name: user?.fullName || contact.pushname,
        userId: user?.id,
        direction: "outgoing",
        senderType: "ai",
        body: reply,
      });
      await db.execute("UPDATE whatsapp_accounts SET last_error=NULL WHERE id=?", [account.id]);
      await enqueueVoice(account,Number(textMessage.id),{phone,chatId:msg.from,name:user?.fullName||contact.pushname,userId:user?.id,reply});
      void processVoiceJobs(client,account);
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error || "Unknown WhatsApp message error");
      const usefulDetail = detail.trim().length > 3 ? detail.trim() : `WhatsApp message processing failed (${detail || "unknown error"}).`;
      await db.execute("UPDATE whatsapp_accounts SET last_error=? WHERE id=?", [
        usefulDetail.slice(0, 500),
        account.id,
      ]);
      publishToUsers(await recipients(account), {
        type: "whatsapp.error",
        data: { accountId: account.id, message: usefulDetail },
      });
    }
  });
  async function startupFailed(error: unknown) {
    if (clients.get(accountId) !== client) return;
    stopStartupTimers();
    const detail = errorMessage(error);
    const transient = /browser is already running|userDataDir|ERR_NETWORK_CHANGED|ERR_INTERNET_DISCONNECTED/i.test(detail);
    clients.delete(accountId);
    startingClients.add(accountId);
    try {
      await client.destroy().catch(() => undefined);
      if (transient && attempt < 2) {
        await update(account, "INITIALIZING");
        await new Promise((resolve) => setTimeout(resolve, /ERR_/i.test(detail) ? 15_000 : 5_000));
      } else {
        await update(account, "DISCONNECTED", null, detail);
        return;
      }
    } finally {
      startingClients.delete(accountId);
    }
    void boot(account, attempt + 1);
  }
  void client.initialize().catch(startupFailed);
}
export async function connectCustomerBot(auth:Auth){
  const key="customer-bot-"+auth.userId;
  await db.execute("INSERT INTO whatsapp_accounts(account_type,owner_user_id,session_key,display_name,created_by,status) VALUES('customer_bot',?,?,'Website and WhatsApp assistant',?,'INITIALIZING') ON DUPLICATE KEY UPDATE session_key=VALUES(session_key)",[auth.userId,key,auth.userId]);
  const [rows]=await db.query<RowDataPacket[]>("SELECT * FROM whatsapp_accounts WHERE session_key=? AND owner_user_id=?",[key,auth.userId]);
  const account=rows[0]!;
  if(account.status==="DISCONNECTED" && clients.has(Number(account.id)))return relink(auth,account.id);
  if(account.status!=="CONNECTED")void boot(account);
  return {id:account.id};
}
export async function initializeWhatsapp() {
  const [rows] = await db.query<RowDataPacket[]>(
    "SELECT * FROM whatsapp_accounts",
  );
  for (const row of rows) {
    void boot(row);
  }
}
export async function processPendingWhatsappVoices(){const[accounts]=await db.query<RowDataPacket[]>("SELECT * FROM whatsapp_accounts WHERE status='CONNECTED' AND account_type<>'customer_bot'");for(const account of accounts){const client=clients.get(Number(account.id));if(client)await recoverMissingVoiceReplies(client,account)}}
export async function shutdownWhatsapp() {
  await Promise.all(
    [...clients.values()].map((client) =>
      client.destroy().catch(() => undefined),
    ),
  );
  clients.clear();
}
function permitted(auth: Auth, account: any) {
  if(account.account_type==="customer_bot")return auth.role==="user" && Number(account.owner_user_id)===auth.userId;
  if (auth.role === "super_admin") return true;
  if (account.account_type === "agent")
    return (
      Number(account.owner_user_id) === auth.userId ||
      (auth.role === "admin" &&
        Number(account.organization_id) === auth.organizationId)
    );
  return (
    Number(account.organization_id) === auth.organizationId &&
    ["admin", "accountant"].includes(auth.role)
  );
}
export async function list(auth: Auth) {
  const [rows] = await db.query<RowDataPacket[]>(
    `SELECT a.id,a.account_type accountType,a.is_primary_notification_sender primaryNotificationSender,a.organization_id organizationId,a.owner_user_id ownerUserId,a.display_name displayName,a.phone_e164 phone,a.status,a.qr_data qrData,a.auto_reply_enabled autoReplyEnabled,a.knowledge_text knowledge,a.last_error lastError,o.name organization,u.full_name ownerName FROM whatsapp_accounts a LEFT JOIN organizations o ON o.id=a.organization_id LEFT JOIN users u ON u.id=a.owner_user_id WHERE a.account_type<>'customer_bot' ${auth.role === "super_admin" ? "" : auth.role === "agent" ? "AND a.owner_user_id=?" : "AND a.organization_id=?"} ORDER BY a.id`,
    auth.role === "super_admin"
      ? []
      : [auth.role === "agent" ? auth.userId : auth.organizationId],
  );
  return { items: rows.map((row) => ({ ...row, lastError: publicWhatsappError(row.lastError ? String(row.lastError) : null) })) };
}
export async function create(auth: Auth, data: any) {
  let type = data.accountType,
    org = data.organizationId || auth.organizationId || null,
    owner = data.ownerUserId || null;
  if (auth.role === "agent") {
    type = "agent";
    org = auth.organizationId;
    owner = auth.userId;
  } else if (auth.role === "admin") {
    if (type === "platform")
      throw Object.assign(
        new Error("Platform WhatsApp is restricted to Super Admin."),
        { statusCode: 403 },
      );
    org = auth.organizationId;
  }
  if (type === "platform" && auth.role !== "super_admin")
    throw Object.assign(new Error("Forbidden"), { statusCode: 403 });
  if (type === "platform") {
    const [primary] = await db.query<RowDataPacket[]>("SELECT id FROM whatsapp_accounts WHERE account_type='platform' AND is_primary_notification_sender=1 LIMIT 1");
    if (primary[0]) throw Object.assign(new Error("The primary Phynxa OTP WhatsApp already exists. Use that account for platform notifications."), { statusCode: 409 });
  }
  if (type === "agent") {
    const [agents] = await db.query<RowDataPacket[]>(
      "SELECT id,organization_id FROM users WHERE id=? AND role='agent' AND status='active' AND deleted_at IS NULL",
      [owner],
    );
    if (!agents[0] || Number(agents[0].organization_id) !== Number(org))
      throw Object.assign(
        new Error("Select an active agent from the same company."),
        { statusCode: 400 },
      );
  }
  const key = `${type}-${org || 0}-${owner || 0}-${Date.now()}`;
  const [result] = await db.execute<ResultSetHeader>(
    "INSERT INTO whatsapp_accounts(account_type,is_primary_notification_sender,organization_id,owner_user_id,session_key,display_name,auto_reply_enabled,knowledge_text,created_by,status) VALUES (?,?,?,?,?,?,?,?,?, 'INITIALIZING')",
    [
      type,
      type === "platform" ? 1 : 0,
      org,
      owner,
      key,
      data.displayName,
      type === "platform" ? 1 : data.autoReplyEnabled ? 1 : 0,
      type === "platform" ? null : data.knowledge || null,
      auth.userId,
    ],
  );
  const [rows] = await db.query<RowDataPacket[]>(
    "SELECT * FROM whatsapp_accounts WHERE id=?",
    [result.insertId],
  );
  void boot(rows[0]);
  return { id: result.insertId };
}
export async function configure(auth: Auth, id: number, data: any) {
  const [rows] = await db.query<RowDataPacket[]>(
    "SELECT * FROM whatsapp_accounts WHERE id=?",
    [id],
  );
  if (!rows[0] || !permitted(auth, rows[0]))
    throw Object.assign(new Error("WhatsApp account not found."), {
      statusCode: 404,
    });
  const platform = rows[0].account_type === "platform";
  await db.execute(
    "UPDATE whatsapp_accounts SET auto_reply_enabled=?,knowledge_text=?,display_name=COALESCE(?,display_name) WHERE id=?",
    [
      platform ? 1 : (data.autoReplyEnabled ?? rows[0].auto_reply_enabled),
      platform ? null : (data.knowledge ?? rows[0].knowledge_text),
      data.displayName ?? null,
      id,
    ],
  );
  return { saved: true };
}
export async function messages(auth: Auth, id: number) {
  const [accounts] = await db.query<RowDataPacket[]>(
    "SELECT * FROM whatsapp_accounts WHERE id=?",
    [id],
  );
  if (!accounts[0] || !permitted(auth, accounts[0]))
    throw Object.assign(new Error("WhatsApp account not found."), {
      statusCode: 404,
    });
  const [items] = await rawDb.query<RowDataPacket[]>(
    `SELECT wm.id,COALESCE(u.phone_e164,wm.contact_phone) phone,
            COALESCE(u.full_name,wm.contact_name) name,wm.matched_user_id matchedUserId,
            wm.direction,wm.sender_type senderType,wm.body,wm.message_type messageType,
            wm.attachment_name attachmentName,wm.attachment_mime attachmentMime,
            wm.attachment_data attachmentData,wm.created_at createdAt
       FROM whatsapp_messages wm
       LEFT JOIN users u ON u.id=wm.matched_user_id AND u.deleted_at IS NULL
      WHERE wm.account_id=? ORDER BY wm.id DESC LIMIT 5000`,
    [id],
  );
  for (const item of items) item.attachmentData = await attachmentUrl(item.attachmentData, "whatsapp");
  return { items: items.reverse() };
}
export async function send(
  auth: Auth,
  id: number,
  phone: string,
  body: string,
  attachment?: { name: string; mime: string; data: string },
) {
  const [accounts] = await db.query<RowDataPacket[]>(
    "SELECT * FROM whatsapp_accounts WHERE id=?",
    [id],
  );
  const account = accounts[0];
  if (!account || !permitted(auth, account))
    throw Object.assign(new Error("WhatsApp account not found."), {
      statusCode: 404,
    });
  const client = clients.get(id);
  if (!client)
    throw Object.assign(new Error("WhatsApp is not connected."), {
      statusCode: 409,
    });
  const normalized = normalizePhone(phone);
  const [recentChats] = await db.query<RowDataPacket[]>(
    "SELECT wa_message_id FROM whatsapp_messages WHERE account_id=? AND contact_phone=? AND direction='incoming' AND wa_message_id IS NOT NULL ORDER BY id DESC LIMIT 1",
    [id, normalized],
  );
  const chatId = remoteFromMessageId(recentChats[0]?.wa_message_id) || `${normalized.slice(1)}@c.us`;
  let persistedAttachment = attachment;
  let sentMessage:any;
  if (attachment) {
    if (attachment.mime.startsWith("audio/")) {
      const converted = await whatsappVoiceMedia(attachment.data);
      persistedAttachment = { name: "Voice message.ogg", mime: "audio/ogg; codecs=opus", data: converted.dataUrl };
      sentMessage = await client.sendMessage(chatId, converted.media, { caption: body || undefined, sendAudioAsVoice: true });
    } else {
      const base64 = attachment.data.split(",", 2)[1] || attachment.data;
      const media = new MessageMedia(attachment.mime, base64, attachment.name);
      sentMessage = await client.sendMessage(chatId, media, { caption: body || undefined });
    }
  } else sentMessage = await client.sendMessage(chatId, body);
  return store(account, {
    messageId: sentMessage?.id?._serialized,
    phone: normalized,
    direction: "outgoing",
    senderType: "manual",
    body,
    messageType: persistedAttachment ? persistedAttachment.mime.startsWith("audio/") ? "audio" : persistedAttachment.mime.startsWith("image/") ? "image" : persistedAttachment.mime.startsWith("video/") ? "video" : "document" : "text",
    attachmentName: persistedAttachment?.name,
    attachmentMime: persistedAttachment?.mime,
    attachmentData: persistedAttachment?.data,
  });
}
export async function sendPlatformOtp(phone: string, code: string) {
  const [rows] = await db.query<RowDataPacket[]>(
    "SELECT * FROM whatsapp_accounts WHERE account_type='platform' AND is_primary_notification_sender=1 AND status='CONNECTED' ORDER BY id LIMIT 1",
  );
  if (!rows[0]) return false;
  const client = clients.get(Number(rows[0].id));
  if (!client) return false;
  const normalized = normalizePhone(phone);
  if (!normalized) return false;
  const chatId = await resolveNotificationChatId(client, Number(rows[0].id), normalized);
  if (!chatId) return false;
  await client.sendMessage(
    chatId,
    `Your Phynxa verification code is ${code}. It expires in 10 minutes.`,
  );
  return true;
}
async function resolveNotificationChatId(client: InstanceType<typeof Client>, accountId: number, phone: string, userId?: number, existingConversationOnly=false) {
  const [recent] = await db.query<RowDataPacket[]>(
    `SELECT wa_message_id FROM whatsapp_messages
      WHERE account_id=? AND direction='incoming' AND wa_message_id IS NOT NULL
        AND (contact_phone=? OR (? IS NOT NULL AND matched_user_id=?))
      ORDER BY (matched_user_id=?) DESC,id DESC LIMIT 1`,
    [accountId, phone, userId || null, userId || null, userId || 0],
  );
  const knownChat = remoteFromMessageId(recent[0]?.wa_message_id);
  if (knownChat) {
    if (knownChat.endsWith("@lid")) return knownChat;
    const knownIdentity = await client.getContactLidAndPhone([knownChat]).catch(() => []);
    if (knownIdentity[0]?.lid) return String(knownIdentity[0].lid);
    if (knownChat.endsWith("@c.us")) return knownChat;
  }
  // System notifications must not create unsolicited WhatsApp chats. Only OTP
  // delivery may resolve a new recipient because that action is user-requested.
  if (existingConversationOnly) return null;
  const digits = normalizePhone(phone).slice(1);
  if (!digits) return null;
  const registered = await client.getNumberId(digits).catch(() => null);
  // Never manufacture a @c.us address. Newer WhatsApp accounts use LIDs and
  // sending to an unverified constructed ID raises "No LID for user".
  if (!registered?._serialized) return null;
  const identity = await client.getContactLidAndPhone([registered._serialized]).catch(() => []);
  return identity[0]?.lid ? String(identity[0].lid) : registered._serialized;
}
export async function sendPlatformNotification(
  userId: number,
  title: string,
  message: string,
) {
  const [users] = await db.query<RowDataPacket[]>(
    `SELECT COALESCE(NULLIF(p.whatsapp_e164,''),u.phone_e164) phone,
     JSON_UNQUOTE(JSON_EXTRACT(p.notification_preferences,'$.whatsapp')) preference
     FROM users u LEFT JOIN user_profiles p ON p.user_id=u.id
     WHERE u.id=? AND u.status='active' AND u.deleted_at IS NULL`,
    [userId],
  );
  const phone = normalizePhone(String(users[0]?.phone || ""));
  if (users[0]?.preference === "false") return "disabled";
  if (!phone) return "missing_recipient";
  const [rows] = await db.query<RowDataPacket[]>(
    "SELECT id FROM whatsapp_accounts WHERE account_type='platform' AND is_primary_notification_sender=1 AND status='CONNECTED' ORDER BY id LIMIT 1",
  );
  if (!rows[0]) return "sender_offline";
  const client = clients.get(Number(rows[0].id));
  if (!client) return "sender_offline";
  const chatId = await resolveNotificationChatId(client, Number(rows[0].id), phone, userId, true);
  if (!chatId) throw Object.assign(new Error("WhatsApp notification skipped because this recipient has not started a chat with Phynxa."), { permanent: true });
  try {
    await client.sendMessage(chatId, `*${title}*\n\n${message}\n\n— Phynxa`);
  } catch (error) {
    const detail = errorMessage(error, "WhatsApp could not deliver the notification.");
    if (/No LID for user|not registered on WhatsApp|invalid.*wid/i.test(detail))
      throw Object.assign(new Error("The recipient phone number is not registered on WhatsApp."), { permanent: true });
    throw error;
  }
  return "sent";
}
export async function relink(auth: Auth, id: number) {
  const [rows] = await db.query<RowDataPacket[]>(
    "SELECT * FROM whatsapp_accounts WHERE id=?",
    [id],
  );
  const account = rows[0];
  if (!account || !permitted(auth, account))
    throw Object.assign(new Error("WhatsApp account not found."), {
      statusCode: 404,
    });
  if (startingClients.has(id) || intentionalStops.has(id)) return { relinking: true };
  const client = clients.get(id);
  clients.delete(id);
  intentionalStops.add(id);
  if (client) {
    await client.destroy().catch(() => undefined);
    await new Promise((resolve) => setTimeout(resolve, 1200));
  }
  const sessionKey = String(account.session_key || "");
  if (!/^[-_\w]+$/i.test(sessionKey))
    throw Object.assign(new Error("The WhatsApp session key is invalid."), { statusCode: 500 });
  try {
    await rm(resolve(whatsappAuthPath, `session-${sessionKey}`), {
      recursive: true,
      force: true,
      maxRetries: 6,
      retryDelay: 500,
    });
  } catch {
    intentionalStops.delete(id);
    throw Object.assign(new Error("WhatsApp is still closing. Please wait a few seconds and try again."), { statusCode: 409 });
  }
  await update(account, "INITIALIZING", null, null);
  setTimeout(() => {
    intentionalStops.delete(id);
    void boot(account);
  }, 1500);
  return { relinking: true };
}
