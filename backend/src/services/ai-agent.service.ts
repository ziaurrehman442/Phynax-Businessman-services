import type { FastifyRequest } from "fastify";
import type { RowDataPacket } from "mysql2";
import OpenAI from "openai";
import { GoogleGenAI } from "@google/genai";
import { ZodError } from "zod";
import { db } from "../database/pool.js";
import { decryptSecret } from "../utils/security.js";
import * as customer from "./customer.service.js";
import * as agentService from "./agent.service.js";
import * as adminService from "./admin.service.js";
import { createRequest as requestSchema, document as documentSchema, documentFile, member as memberSchema } from "../schemas/customer.schema.js";
import { createNotifications } from "./notification.service.js";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { readFile,unlink } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { randomUUID } from "node:crypto";
import { config } from "../config.js";

type Auth = FastifyRequest["auth"];
type Attachment = { attachmentName?: string; attachmentMime?: string; attachmentData?: string; extractedName?: string; ocrText?: string; documentNumber?: string; detectedExpiry?: string };
type WorkflowSelection = { serviceId?: number | null; subServiceId?: number | null };
type AiHistoryItem = { role: string; content: string; createdAt?: string | Date } & Attachment;
type AgentDecision = {
  reply: string;
  action: "none" | "create_member" | "save_document" | "replace_document" | "create_request" | "update_request_status" | "update_step_status";
  args: Record<string, unknown>;
};

type CatalogService = {
  id: number;
  name: string;
  description?: string;
  subServices?: Array<Record<string, unknown> & { id: number; name: string }>;
};

const monthNumbers: Record<string, number> = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3,
  apr: 4, april: 4, may: 5, jun: 6, june: 6, jul: 7, july: 7,
  aug: 8, august: 8, sep: 9, sept: 9, september: 9, oct: 10,
  october: 10, nov: 11, november: 11, dec: 12, december: 12,
};

function isoDate(year: number, month: number, day: number) {
  if (year < 1900 || year > 2200 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function normalizeDateInput(value: unknown) {
  if (value === null || value === undefined || value === "") return value;
  const raw = String(value).trim()
    .replace(/^(?:expires?(?:At)?|expiry|expiration|date(?:OfBirth)?|dob)\s*[:=-]\s*/i, "")
    .replace(/(\d)(?:st|nd|rd|th)\b/gi, "$1").replace(/,/g, " ").replace(/\s+/g, " ");
  let match = raw.match(/^(\d{4})[/.\-](\d{1,2})[/.\-](\d{1,2})$/);
  if (match) return isoDate(Number(match[1]), Number(match[2]), Number(match[3])) || raw;
  match = raw.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2}|\d{4})$/);
  if (match) {
    const shortYear = Number(match[3]);
    const year = shortYear < 100 ? (shortYear >= 70 ? 1900 + shortYear : 2000 + shortYear) : shortYear;
    return isoDate(year, Number(match[2]), Number(match[1])) || raw;
  }
  match = raw.match(/^(\d{1,2})\s+([a-z]+)\s+(\d{2}|\d{4})$/i);
  if (match && monthNumbers[match[2]!.toLowerCase()]) {
    const shortYear = Number(match[3]);
    const year = shortYear < 100 ? (shortYear >= 70 ? 1900 + shortYear : 2000 + shortYear) : shortYear;
    return isoDate(year, monthNumbers[match[2]!.toLowerCase()]!, Number(match[1])) || raw;
  }
  match = raw.match(/^([a-z]+)\s+(\d{1,2})\s+(\d{2}|\d{4})$/i);
  if (match && monthNumbers[match[1]!.toLowerCase()]) {
    const shortYear = Number(match[3]);
    const year = shortYear < 100 ? (shortYear >= 70 ? 1900 + shortYear : 2000 + shortYear) : shortYear;
    return isoDate(year, monthNumbers[match[1]!.toLowerCase()]!, Number(match[2])) || raw;
  }
  return raw;
}

function normalizeAiArgs(args: Record<string, unknown>) {
  const normalized = { ...args };
  for (const key of ["expiresAt", "dateOfBirth"])
    if (key in normalized) normalized[key] = normalizeDateInput(normalized[key]);
  if (typeof normalized.dashboardAccess === "string")
    normalized.dashboardAccess = /^(?:yes|true|1|enable|enabled)$/i.test(normalized.dashboardAccess.trim());
  if (typeof normalized.phone === "string")
    normalized.phone = normalized.phone.trim().replace(/[\s()\-]/g, "").replace(/^00/, "+");
  return normalized;
}

function expiryFromOcr(text:string){
  const words="jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";
  const natural=text.match(new RegExp(`(?:expiry|expiration|expires?|valid\\s+(?:until|to)|exp)\\s*(?:date)?\\s*[:\\-]?\\s*(\\d{1,2}\\s+(?:${words})\\s+\\d{2,4}|(?:${words})\\s+\\d{1,2},?\\s+\\d{2,4})`,"i"))?.[1];
  if(natural){const parsed=new Date(natural.replace(/^(\d{1,2})\s+([a-z]+)\s+(\d{2,4})$/i,"$2 $1, $3"));if(!Number.isNaN(parsed.getTime()))return parsed.toISOString().slice(0,10)}
  const labelled=text.match(/(?:expiry|expiration|expires?|valid\s+(?:until|to)|exp)\s*(?:date)?\s*[:\-]?\s*(\d{4}[/.\-]\d{1,2}[/.\-]\d{1,2}|\d{1,2}[/.\-]\d{1,2}[/.\-]\d{2,4})/i)?.[1];
  return labelled?String(normalizeDateInput(labelled)||""):"";
}

async function enrichDocumentOcr(attachment:Attachment){
  if(attachment.ocrText||!attachment.attachmentData||!/^image\/(?:jpeg|png|webp)/i.test(String(attachment.attachmentMime||"")))return attachment;
  try{
    const {createWorker}=await import("tesseract.js");
    const worker=await createWorker("eng");
    try{
      const result=await worker.recognize(attachment.attachmentData);
      const text=String(result.data.text||"").slice(0,20000);
      const documentNumber=text.match(/(?:passport|document|id|identity)\s*(?:no|number|#)?\s*[:\-]?\s*([A-Z0-9-]{5,20})/i)?.[1]||"";
      const labelledName=text.match(/(?:full\s*name|name|given\s*names?|surname)\s*[:\-]\s*([A-Za-z][A-Za-z .'-]{4,80})/i)?.[1]?.trim();
      const extractedName=labelledName||text.split(/\r?\n/).map(line=>line.trim()).find(line=>/^[A-Za-z][A-Za-z .'-]{4,80}$/.test(line)&&line.split(/\s+/).length>=2&&!/(passport|identity|nationality|government|authority|date|expiry)/i.test(line))||"";
      return{...attachment,ocrText:text,extractedName,documentNumber,detectedExpiry:expiryFromOcr(text)};
    }finally{await worker.terminate()}
  }catch{return attachment}
}

function optionLetter(index: number) {
  let value = "";
  for (let current = index; current >= 0; current = Math.floor(current / 26) - 1)
    value = String.fromCharCode(97 + (current % 26)) + value;
  return value;
}

function buildServiceMenu(services: CatalogService[]) {
  return services.map((service, serviceIndex) => ({
    number: serviceIndex + 1,
    serviceId: service.id,
    name: service.name,
    subServices: (service.subServices || []).map((subService, subIndex) => ({
      code: `${serviceIndex + 1}${optionLetter(subIndex)}`,
      subServiceId: subService.id,
      name: subService.name,
    })),
  }));
}

function compactCatalog(services: CatalogService[]): CatalogService[] {
  return services.map((service) => ({
    id: service.id,
    name: service.name,
    ...(service.description ? { description: service.description } : {}),
    subServices: (service.subServices || []).map((subService) => ({
      id: subService.id,
      name: subService.name,
      ...(subService.description ? { description: subService.description } : {}),
      steps: Array.isArray(subService.steps)
        ? subService.steps.map((step: any) => ({
            id: step.id,
            name: step.name,
            description: step.description,
            governmentFee: step.governmentFee,
            companyFee: step.companyFee,
            vat: step.vat,
            totalPrice: step.totalPrice,
            currency: step.currency,
          }))
        : [],
      requestFields: Array.isArray(subService.requestFields)
        ? subService.requestFields.map((field: any) => ({
            id: field.id,
            label: field.label,
            fieldType: field.fieldType,
            placeholder: field.placeholder,
            options: field.options,
            documentTypeId: field.documentTypeId,
            documentType: field.documentType,
            requiresExpiry: Boolean(field.requiresExpiry),
            acceptedMimeTypes: field.acceptedMimeTypes,
          }))
        : [],
    })),
  }));
}

function collectedRequestFields(context:any,history:AiHistoryItem[],serviceId:number,subServiceId:number,args:Record<string,unknown>){
  const service=(context.services as CatalogService[]).find(item=>Number(item.id)===serviceId);
  const subService=service?.subServices?.find(item=>Number(item.id)===subServiceId) as any;
  const fields=Array.isArray(subService?.requestFields)?subService.requestFields:[];
  const supplied=Array.isArray(args.fieldValues)?args.fieldValues.filter((item:any)=>item&&Number(item.fieldId)>0):[];
  const byId=new Map<number,any>(supplied.map((item:any)=>[Number(item.fieldId),item]));
  const transcript=history.map(item=>String(item.content||"")).join("\n");
  const normalizedKey=(value:string)=>value.toLowerCase().replace(/[^a-z0-9]/g,"");
  for(const field of fields){
    if(byId.has(Number(field.id)))continue;
    if(field.fieldType==="document"){
      const document=context.documents.find((item:any)=>Number(item.documentTypeId)===Number(field.documentTypeId)&&(!args.memberId?item.memberId==null:Number(item.memberId)===Number(args.memberId)));
      if(document)byId.set(Number(field.id),{fieldId:Number(field.id),documentId:Number(document.id)});
      continue;
    }
    const direct=Object.entries(args).find(([key])=>normalizedKey(key)===normalizedKey(String(field.label||"")))?.[1];
    let value=typeof direct==="string"?direct.trim():"";
    if(!value){
      const escaped=String(field.label||"").replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
      const matches=[...transcript.matchAll(new RegExp(`(?:\\*\\*)?${escaped}(?:\\*\\*)?\\s*:\\s*([^\\n]+)`,"gi"))];
      value=String(matches.at(-1)?.[1]||"").replace(/^\*+|\*+$/g,"").trim();
    }
    if(!value){
      for(let index=history.length-2;index>=0;index--){
        const prompt=String(history[index]?.content||"");
        if(new RegExp(String(field.label||"").replace(/[.*+?^${}()|[\]\\]/g,"\\$&"),"i").test(prompt)&&/(provide|what|select|choose|enter|\?)/i.test(prompt)){
          const answer=history.slice(index+1).find(item=>item.role==="user"&&String(item.content||"").trim());
          if(answer){value=String(answer.content).trim();break}
        }
      }
    }
    if(value&&!/^(?:yes|no|confirm|proceed|submit)(?:\s+please)?[.!]?$/i.test(value))byId.set(Number(field.id),{fieldId:Number(field.id),value});
  }
  return[...byId.values()];
}

function resolveServiceSelection(message: string, services: CatalogService[]) {
  const selection = message.trim().toLowerCase().replace(/[.\s_-]+/g, "");
  const menu = buildServiceMenu(services);
  for (let serviceIndex = 0; serviceIndex < services.length; serviceIndex += 1) {
    const service = services[serviceIndex];
    if (!service) continue;
    if (selection === String(serviceIndex + 1) || service.name.trim().toLowerCase() === message.trim().toLowerCase())
      return { service, menuItem: menu[serviceIndex], subService: null };
    for (let subIndex = 0; subIndex < (service.subServices || []).length; subIndex += 1) {
      const subService = service.subServices![subIndex];
      if (!subService) continue;
      const code = `${serviceIndex + 1}${optionLetter(subIndex)}`;
      if (selection === code || subService.name.trim().toLowerCase() === message.trim().toLowerCase())
        return { service, menuItem: menu[serviceIndex], subService: { ...subService, code } };
    }
  }
  return null;
}

function parseDecision(text: string): AgentDecision {
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  if (!cleaned) throw new Error("The AI provider returned an empty response.");
  let parsed: Partial<AgentDecision> | null = null;
  try {
    parsed = JSON.parse(cleaned) as Partial<AgentDecision>;
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try { parsed = JSON.parse(cleaned.slice(start, end + 1)) as Partial<AgentDecision>; } catch {}
    }
  }
  if (!parsed?.reply) {
    const partialReply = cleaned.match(/"reply"\s*:\s*"((?:\\.|[^"\\])*)/s)?.[1];
    if (partialReply) {
      let reply = partialReply;
      try { reply = JSON.parse(`"${partialReply}"`) as string; } catch {}
      return { reply: reply.slice(0, 5000), action: "none", args: {} };
    }
    return { reply: cleaned.slice(0, 5000), action: "none", args: {} };
  }
  const action = ["none", "create_member", "save_document", "replace_document", "create_request", "update_request_status", "update_step_status"].includes(String(parsed.action))
    ? parsed.action as AgentDecision["action"]
    : "none";
  return { reply: String(parsed.reply).slice(0, 5000), action, args: parsed.args || {} };
}

function beautifyReply(value: string) {
  let reply = value.trim();
  if (!/[😀-🙏🎉✨✅⏳📄🧾👋👤💰📞😊]/u.test(reply)) {
    const emoji = /success|submitted|created|added|uploaded|updated/i.test(reply) ? "🎉"
      : /document|passport|upload|expiry/i.test(reply) ? "📄"
        : /service|request|application/i.test(reply) ? "🧾"
          : /thank|welcome|glad/i.test(reply) ? "😊" : "✨";
    reply = `${emoji} ${reply}`;
  }
  if (!reply.includes("\n") && reply.length > 180) {
    const sentences = reply.match(/[^.!?]+[.!?]+|[^.!?]+$/g)?.map((item) => item.trim()).filter(Boolean) || [reply];
    if (sentences.length > 1) reply = `${sentences[0]}\n\n${sentences.slice(1).map((item) => `- ${item}`).join("\n")}`;
  }
  return reply;
}

function isActiveConversation(history: AiHistoryItem[]) {
  const previous = [...history].reverse().find((item) => item.role === "assistant" && item.content.trim() && item.createdAt);
  return previous ? Date.now() - new Date(previous.createdAt!).getTime() < 24 * 60 * 60 * 1000 : false;
}

function removeRepeatedGreeting(value: string) {
  return value.replace(/^[^\p{L}\p{N}]*(?:hi|hello|hey)\b[^\n.!?]*[.!?]?\s*/iu, "").trim() || value;
}

function pcmBase64ToWav(data: string, sampleRate = 24000) {
  const pcm = Buffer.from(data, "base64");
  const header = Buffer.alloc(44);
  header.write("RIFF", 0); header.writeUInt32LE(36 + pcm.length, 4); header.write("WAVE", 8);
  header.write("fmt ", 12); header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22); header.writeUInt32LE(sampleRate, 24); header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32); header.writeUInt16LE(16, 34); header.write("data", 36); header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]).toString("base64");
}

async function synthesizeReply(settings: Awaited<ReturnType<typeof providerSettings>>, reply: string) {
  const spoken = reply
    .replace(/\p{Extended_Pictographic}|\uFE0F|\u200D/gu, "")
    .replace(/[*#]/g, "")
    .replace(/^[-•]\s+/gm, "")
    .replace(/\s{2,}/g, " ")
    .trim()
    .slice(0, 3500);
  if (settings.provider === "openai") {
    const client = new OpenAI({ apiKey: settings.apiKey, timeout: 30_000, maxRetries: 1 });
    const audio = await client.audio.speech.create({ model: "gpt-4o-mini-tts", voice: "coral", input: spoken });
    return { attachmentName: "Phynxa AI reply.mp3", attachmentMime: "audio/mpeg", attachmentData: `data:audio/mpeg;base64,${Buffer.from(await audio.arrayBuffer()).toString("base64")}` };
  }
  const client = new GoogleGenAI({ apiKey: settings.apiKey, httpOptions: { apiVersion: "v1beta", timeout: 30_000 } });
  const response = await client.models.generateContent({
    model: "gemini-2.5-flash-preview-tts",
    contents: `Read this Phynxa assistant reply naturally and warmly:\n${spoken}`,
    config: { responseModalities: ["AUDIO"], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: "Kore" } } } },
  });
  const inline = response.candidates?.[0]?.content?.parts?.find((part) => part.inlineData)?.inlineData;
  if (!inline?.data) throw new Error("Gemini did not return synthesized audio.");
  const mime = inline.mimeType || "audio/L16;codec=pcm;rate=24000";
  if (/audio\/L16|pcm/i.test(mime)) {
    const rate = Number(mime.match(/rate=(\d+)/i)?.[1] || 24000);
    return { attachmentName: "Phynxa AI reply.wav", attachmentMime: "audio/wav", attachmentData: `data:audio/wav;base64,${pcmBase64ToWav(inline.data, rate)}` };
  }
  return { attachmentName: "Phynxa AI reply", attachmentMime: mime.split(";")[0], attachmentData: `data:${mime.split(";")[0]};base64,${inline.data}` };
}

async function synthesizeElevenLabs(settings:Awaited<ReturnType<typeof providerSettings>>,reply:string){
  if(!settings.elevenLabsApiKey||!settings.elevenLabsVoiceId)throw new Error("ElevenLabs voice is not configured.");
  const spoken=reply.replace(/\p{Extended_Pictographic}|\uFE0F|\u200D/gu,"").replace(/[*#]/g,"").replace(/^[-•]\s+/gm,"").replace(/\s{2,}/g," ").trim().slice(0,3500);
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),45_000);
  try{
    const response=await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(settings.elevenLabsVoiceId)}?output_format=mp3_44100_128`,{method:"POST",headers:{"xi-api-key":settings.elevenLabsApiKey,"content-type":"application/json","accept":"audio/mpeg"},body:JSON.stringify({text:spoken,model_id:settings.elevenLabsModel||"eleven_multilingual_v2",voice_settings:{stability:0.5,similarity_boost:0.8,style:0.15,use_speaker_boost:true,speed:1}}),signal:controller.signal});
    if(!response.ok){const detail=(await response.text()).slice(0,500);throw new Error(`ElevenLabs voice request failed (HTTP ${response.status}): ${detail}`)}
    return{attachmentName:"Phynxa AI reply.mp3",attachmentMime:"audio/mpeg",attachmentData:`data:audio/mpeg;base64,${Buffer.from(await response.arrayBuffer()).toString("base64")}`};
  }finally{clearTimeout(timer)}
}

async function synthesizeOfflineFemale(reply:string){
  if(process.platform!=="win32")throw new Error("Offline speech fallback is unavailable on this server.");
  const spoken=reply.replace(/\p{Extended_Pictographic}|\uFE0F|\u200D/gu,"").replace(/[*#]/g,"").replace(/^[-â€¢]\s+/gm,"").replace(/\s{2,}/g," ").trim().slice(0,3500),output=join(tmpdir(),`phynxa-voice-${randomUUID()}.wav`);
  const script=`Add-Type -AssemblyName System.Speech; $s=New-Object System.Speech.Synthesis.SpeechSynthesizer; try{$s.SelectVoiceByHints([System.Speech.Synthesis.VoiceGender]::Female)}catch{}; $s.Rate=0; $s.SetOutputToWaveFile($env:PHYNXA_VOICE_OUT); $s.Speak($env:PHYNXA_VOICE_TEXT); $s.Dispose()`;
  try{await promisify(execFile)("powershell.exe",["-NoProfile","-NonInteractive","-Command",script],{timeout:45_000,env:{...process.env,PHYNXA_VOICE_OUT:output,PHYNXA_VOICE_TEXT:spoken}});const data=(await readFile(output)).toString("base64");return{attachmentName:"Phynxa AI reply.wav",attachmentMime:"audio/wav",attachmentData:`data:audio/wav;base64,${data}`}}finally{await unlink(output).catch(()=>undefined)}
}

export async function synthesizeCustomerReply(reply: string) {
  const settings=await providerSettings();
  if(settings.ttsProvider==="elevenlabs")try{return await synthesizeElevenLabs(settings,reply)}catch(error){console.warn("ElevenLabs TTS unavailable; using configured provider voice",(error as Error).message)}
  try{return await synthesizeReply(settings,reply)}catch(error){console.warn("Cloud TTS unavailable; using offline female voice",(error as Error).message);return synthesizeOfflineFemale(reply)}
}

export async function generateWhatsappReply(input:{message:string;name:string;knownUser:boolean;knowledge:string;company:string;history?:Array<{role:string;content:string}>;attachment?:Attachment}){
  const settings=await providerSettings();
  const policy=`You are a warm WhatsApp service assistant for ${input.company}. Reply naturally and concisely, without markdown tables. Maintain the conversation state from recentConversation. Never restart signup or ask again for information the sender already supplied. ${input.knownUser?`The sender is an authenticated existing customer named ${input.name}; address them by first name when natural and never expose another user's data.`:`The phone number is not registered. Do not claim they have an account. If they want a service, collect signup details one question at a time in this order: email, full name, then any other required detail. Acknowledge the latest answer and ask only the next missing question.`} This fallback is conversational only: never say signup is complete, a service is activated, a request is being processed/submitted, or that an action was completed. Those statements are allowed only in the authenticated system workflow after a real database action. Use only the supplied account-specific knowledge and registered company catalog. Never invent, infer, recommend, or name a service absent from that catalog. If no active services are supplied, say none are currently registered. Knowledge: ${input.knowledge||"No additional knowledge supplied."} Never reveal internal IDs, secrets, other customers, or unrelated company information. Return exactly one JSON object with keys reply, action, args, using action="none" and args={}.`;
  const decision=await askModel(settings,JSON.stringify({channel:"whatsapp",knownUser:input.knownUser,customerName:input.name,recentConversation:(input.history||[]).slice(-20),currentMessage:input.message,attachment:input.attachment?{name:input.attachment.attachmentName,mime:input.attachment.attachmentMime}:null}),input.attachment,policy);
  return removeRepeatedGreeting(decision.reply).slice(0,3000);
}

export async function transcribeCustomerVoice(attachmentData:string,attachmentMime="audio/ogg"){
  const settings=await providerSettings();
  const base64=attachmentData.split(",",2)[1]||"";
  if(!base64)throw new Error("The voice message is empty.");
  if(settings.provider==="openai"){
    const form=new FormData();
    form.append("model","whisper-1");
    form.append("file",new Blob([Buffer.from(base64,"base64")],{type:attachmentMime.split(";",1)[0]}),"voice.ogg");
    const response=await fetch("https://api.openai.com/v1/audio/transcriptions",{method:"POST",headers:{Authorization:`Bearer ${settings.apiKey}`},body:form,signal:AbortSignal.timeout(120000)});
    if(!response.ok)throw new Error(`Voice transcription failed (HTTP ${response.status}).`);
    const result=await response.json() as {text?:string};
    return String(result.text||"").trim();
  }
  const client=new GoogleGenAI({apiKey:settings.apiKey,httpOptions:{apiVersion:"v1beta"}});
  const result=await client.models.generateContent({model:settings.model,contents:[{role:"user",parts:[{text:"Transcribe this voice message exactly. Return only the spoken words, without commentary, labels, markdown, or quotation marks."},{inlineData:{mimeType:attachmentMime.split(";",1)[0],data:base64}}]}],config:{temperature:0,maxOutputTokens:1000,thinkingConfig:{thinkingBudget:0}}});
  return String(result.text||"").trim();
}

async function providerSettings() {
  const [rows] = await db.query<RowDataPacket[]>(
    "SELECT setting_value value FROM platform_settings WHERE setting_key='ai_provider'",
  );
  const raw = rows[0]?.value;
  const value = typeof raw === "string" ? JSON.parse(raw) : raw || {};
  const enabled = value.enabled === true || value.enabled === 1 || value.enabled === "true";
  if (!enabled || !value.apiKeyCiphertext)
    throw Object.assign(new Error("The AI assistant has not been configured by the platform administrator."), { statusCode: 503 });
  const configuredModel = String(value.model).trim();
  const compatibleGeminiModel =
    ["gemini-2.5-flash-lite", "gemini-3.5-flash-lite"].includes(configuredModel) || /(?:^|[-_.])live(?:[-_.]|$)/i.test(configuredModel)
      ? "gemini-flash-latest"
      : configuredModel;
  return {
    provider: value.provider as "openai" | "gemini",
    model:
      value.provider === "gemini" ? compatibleGeminiModel : configuredModel,
    apiKey: decryptSecret(String(value.apiKeyCiphertext)),
    ttsProvider:(config.ELEVENLABS_API_KEY&&config.ELEVENLABS_VOICE_ID?"elevenlabs":value.ttsProvider||"default") as "default"|"elevenlabs",
    elevenLabsApiKey:config.ELEVENLABS_API_KEY||(value.elevenLabsApiKeyCiphertext?decryptSecret(String(value.elevenLabsApiKeyCiphertext)):""),
    elevenLabsVoiceId:config.ELEVENLABS_VOICE_ID||String(value.elevenLabsVoiceId||""),
    elevenLabsModel:config.ELEVENLABS_MODEL_ID||String(value.elevenLabsModel||"eleven_multilingual_v2"),
  };
}

async function safeCustomerContext(auth: Auth) {
  const [users] = await db.query<RowDataPacket[]>(
    "SELECT id,full_name fullName,email,phone_e164 phone FROM users WHERE id=?",
    [auth.userId],
  );
  const [ownership] = await db.query<RowDataPacket[]>(
    `SELECT o.id,o.name,p.email,p.phone_e164 phone,p.address
     FROM client_ownerships co JOIN organizations o ON o.id=co.organization_id
     LEFT JOIN organization_profiles p ON p.organization_id=o.id
     WHERE co.client_user_id=? AND co.released_at IS NULL LIMIT 1`,
    [auth.userId],
  );
  const organizationId = Number(ownership[0]?.id || 0);
  const [admins] = organizationId
    ? await db.query<RowDataPacket[]>(
        "SELECT full_name fullName,email,phone_e164 phone FROM users WHERE organization_id=? AND role='admin' AND status='active' AND deleted_at IS NULL ORDER BY id LIMIT 5",
        [organizationId],
      )
    : [[] as RowDataPacket[]];
  const [agentRows] = await db.query<RowDataPacket[]>(
    `SELECT DISTINCT r.service_id serviceId,r.sub_service_id subServiceId,ps.name service,ss.name subService,
      a.id,a.full_name fullName,a.email,a.phone_e164 phone
     FROM platform_requests r JOIN platform_services ps ON ps.id=r.service_id
     LEFT JOIN service_sub_services ss ON ss.id=r.sub_service_id JOIN users a ON a.id=r.assigned_agent_id
     WHERE r.customer_user_id=? ORDER BY r.id DESC`,
    [auth.userId],
  );
  const [generalRows] = await db.query<RowDataPacket[]>(
    "SELECT setting_value value FROM platform_settings WHERE setting_key='general'",
  );
  const generalRaw = generalRows[0]?.value;
  const general = typeof generalRaw === "string" ? JSON.parse(generalRaw) : generalRaw || {};
  const [members, catalog, documents, requests, walletRows] = await Promise.all([
    customer.members(auth.userId),
    customer.catalog(auth.userId),
    customer.documents(auth.userId),
    customer.requests(auth.userId),
    db.query<RowDataPacket[]>(`SELECT COALESCE(SUM(CASE WHEN direction='income' THEN amount WHEN direction IN ('subtraction','refund') THEN -amount ELSE 0 END),0) balance,COALESCE(MAX(currency),'AED') currency FROM platform_transactions WHERE customer_user_id=? AND status='completed'`,[auth.userId]),
  ]);
  const services = compactCatalog(catalog.items as CatalogService[]);
  return {
    customer: users[0],
    members: members.items.map((member) => ({
      id: member.id,
      fullName: member.fullName,
      relationshipRole: member.relationshipRole,
      dateOfBirth: member.dateOfBirth,
      gender: member.gender,
      nationality: member.nationality,
      identityNumber: member.identityNumber,
      phone: member.phone,
      email: member.email,
      dashboardAccess: Boolean(member.dashboardAccess),
    })),
    linkedCompany: ownership[0] ? { ...ownership[0], admins } : null,
    phynxa: { name: "Phynxa", supportEmail: general.supportEmail || "support@phynxa.com" },
    assignedAgentsByService: agentRows,
    services,
    serviceMenu: buildServiceMenu(services),
    documents: documents.items.map((item) => ({
      id: item.id,
      name: item.name,
      documentTypeId: item.documentTypeId,
      documentType: item.documentType,
      memberId: item.memberId,
      documentNumber: item.documentNumber,
      extractedName: item.extractedName,
      nameMismatchConfirmed: Boolean(item.nameMismatchConfirmed),
      expiresAt: item.expiresAt,
      status: item.status,
    })),
    requests: requests.items.slice(0, 10),
    wallet: { balance: Number(walletRows[0][0]?.balance || 0), currency: String(walletRows[0][0]?.currency || "AED") },
  };
}

const policy = `You are Phynxa's friendly service-request assistant. Speak naturally and warmly. Address the signed-in customer by first name when appropriate.
RESPONSE STYLE:
- Communicate like a polished social messaging assistant: natural, friendly, direct, and relaxed—not like a formal letter or call-center script.
- Say Hi/Hello only for the first assistant reply in a conversation, or when conversationState.returningAfterLongBreak=true. Never greet again during an active conversation and never repeat the customer's name unnecessarily.
- Make replies easy to scan. Never write a dense block of text when presenting status, services, documents, steps, contact details, or choices.
- Use short headings and separate lines. Use concise bullet points beginning with "- ".
- Use a small number of relevant, professional emojis as visual labels: 👋 greeting, 👤 beneficiary, 🧾 service/request, 📄 documents, ✅ completed, ⏳ pending/in progress, 💰 fees, 📞 contact, and 🎉 success. Do not repeat emojis excessively.
- Use **bold** for important names, selected services, statuses, and the next action. Keep ordinary conversational replies to at most two short sentences.
- For an application status answer, format it like: heading, beneficiary, service, status, step bullets, then one short question. Do not combine those details into a paragraph.
PRIVACY AND AUTHORIZATION RULES (mandatory):
- Use only the supplied authenticated customer context. Never search for, infer, expose, or mention unrelated users, customers, members, agents, companies, or administrators.
- A member lookup is limited to members listed under this customer profile.
- Agent details may only come from assignedAgentsByService and only for the requested service. Never list unassigned agents. You may share that assigned agent's name, email, and phone.
- Company contact details may only come from linkedCompany and its active admins. Phynxa details may only come from phynxa.
- Never reveal internal IDs unless needed by the application action JSON.
WORKFLOW RULES:
- For greetings, respond like a helpful human and ask how you can help.
- When the customer asks for wallet, balance, funds, or available credit, answer directly from wallet. Never estimate or invent a balance.
- For a service request, first establish the beneficiary: self or one named member. If a named member is absent, collect full name, relationship/role, phone, email, and whether dashboard access is wanted, one missing answer at a time, then use create_member.
- Show only services in services (the linked company's catalog). You may say Phynxa can check other services if the user names one, but never fabricate availability.
- Whenever the customer asks about available services, wants to start a service, or has not yet selected one, show the COMPLETE serviceMenu. Use this exact readable hierarchy: each main service on a numbered line (for example "1. Main service"), followed by every sub-service on an indented lettered line (for example "   a. Sub-service"). End with: "Reply with the code or name, for example 1a."
- Never describe only one main service when more services exist in serviceMenu, and never omit its sub-services.
- Accept either a code such as 1a or an exact service/sub-service name. When selectedCatalogItem contains a subService, treat it as the customer's explicit selection; do not ask them to choose the service again. Continue with the beneficiary if still unknown, otherwise show the complete required-document list and begin the configured questions.
- If selectedCatalogItem contains only a main service, show only that main service's lettered sub-services and ask the customer to select one.
- After a sub-service is chosen, present the COMPLETE required document list first. Then collect required input fields one at a time.
- Ask for documents one at a time. For each requirement, check documents first. If an existing matching document exists, ask whether to reuse it or replace it. Do not replace without explicit confirmation.
- An uploaded chat attachment may be saved only with save_document or replace_document and must match the chosen requirement.
- OCR metadata for an attachment is supplied in attachment. Use extractedName, documentNumber, and detectedExpiry in save_document args. If extractedName does not match the beneficiary, explain both names and ask whether to use this document anyway. On an explicit answer such as "use this one", set nameMismatchConfirmed=true and save the same attachment.
- If the selected document type requires expiry and detectedExpiry is empty, ask for the expiry date before save_document. When the customer supplies it, set expiresAt and save the same attachment. Never repeatedly attempt the upload without the missing expiry date.
- Understand dates written naturally or numerically (for example 10 Oct 2027, October 10 2027, 10-10-2027, 10/10/2027, or 2027-10-10). Put the understood date in expiresAt; the backend will normalize it to YYYY-MM-DD. Never ask the customer to reformat a date you can understand.
- Before create_request, summarize beneficiary, service, documents, inputs, and fees when present, and ask for explicit confirmation. Never submit based on an ambiguous yes from an earlier question.
- When the immediately preceding assistant message asks for submission confirmation, understand natural confirmations such as "please proceed", "no questions, proceed", "go ahead", and "submit it". If all required data is complete, return create_request immediately; otherwise ask only for the next missing item.
- For create_request, fieldValues must include each request field. Document fields use documentId; other fields use value.
- Return exactly one JSON object with keys reply, action, args. action is none, create_member, save_document, replace_document, or create_request. Use none when asking a question.
- Never claim a request was submitted, processed, finalized, registered, or that the team will be in touch unless you return create_request with complete arguments and the backend returns success. Do not use "we will be in touch" as a substitute for completing the workflow.
- After a successful request, give the real request number and explain that it can be tracked in My applications. For later acknowledgements such as "ok" or "thanks", respond briefly without claiming another action or promising future contact.
- Never claim an action succeeded before the backend returns success.`;

async function askModel(settings: Awaited<ReturnType<typeof providerSettings>>, prompt: string, attachment?: Attachment, systemPolicy = policy): Promise<AgentDecision> {
  let text = "";
  if (settings.provider === "openai") {
    const client = new OpenAI({ apiKey: settings.apiKey, maxRetries: 1 });
    const result = await client.chat.completions.create({
      model: settings.model,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: systemPolicy },
        { role: "user", content: prompt },
      ],
    });
    text = result.choices[0]?.message.content || "";
  } else {
    const client = new GoogleGenAI({
      apiKey: settings.apiKey,
      httpOptions: { apiVersion: "v1beta" },
    });
    let result;
    let lastFailure: unknown;
    const preferredModel = settings.model.replace(/^models\//, "");
    const candidateModels = [...new Set([preferredModel, "gemini-3.5-flash"])].slice(0, 2);
    for (const model of candidateModels) {
      for (let attempt = 0; attempt < 1; attempt += 1) {
        try {
          const mediaPart = attachment?.attachmentData && attachment.attachmentMime && /^(audio\/|image\/|application\/pdf)/i.test(attachment.attachmentMime)
            ? { inlineData: { mimeType: attachment.attachmentMime, data: attachment.attachmentData.split(",", 2)[1] || "" } }
            : null;
          result = await client.models.generateContent({
            model,
            contents: mediaPart
              ? [{ role: "user", parts: [{ text: `${prompt}\nAnalyze the attached ${attachment?.attachmentMime?.startsWith("audio/") ? "voice message and treat its speech as the customer's current message" : "customer file, extract relevant document fields, and continue the current workflow"}.` }, mediaPart] }]
              : prompt,
            config: {
              systemInstruction: systemPolicy,
              responseMimeType: "application/json",
              maxOutputTokens: 2400,
              temperature: 0.2,
              thinkingConfig: { thinkingBudget: 0 },
            },
          });
          break;
        } catch (reason) {
          lastFailure = reason;
          const failure = reason as Error & { status?: number; statusCode?: number };
          const status = Number(failure.status || failure.statusCode || 0);
          const transient = status === 503 || status === 504 || /unavailable|overloaded|deadline|503|504/i.test(failure.message);
          const unavailableModel = status === 404 || /not found|no longer available/i.test(failure.message);
          if (!transient && !unavailableModel) throw reason;
          if (unavailableModel) break;
        }
      }
      if (result) break;
    }
    if (!result) throw lastFailure || Object.assign(new Error("Gemini remained unavailable after retrying."), { status: 503 });
    text = result.text || "";
  }
  return parseDecision(text);
}

export async function generateWebsiteCode(instructions:string,prompt:string,schema:Record<string,unknown>) {
  const settings=await providerSettings();
  let content:string|undefined|null, tokens:number|undefined;
  if(settings.provider==="openai"){
    const client=new OpenAI({apiKey:settings.apiKey,timeout:120000,maxRetries:0});
    const result=await client.chat.completions.create({model:settings.model,max_completion_tokens:12000,
      response_format:{type:"json_schema",json_schema:{name:"website_change",strict:true,schema}},messages:[{role:"system",content:instructions},{role:"user",content:prompt}]});
    if(result.choices[0]?.finish_reason==="length")throw Object.assign(new Error("The AI reached its output limit."),{code:"builder_output_limit"});
    content=result.choices[0]?.message.content;
    tokens=result.usage?.total_tokens;
  }else{
    const client=new GoogleGenAI({apiKey:settings.apiKey,httpOptions:{apiVersion:"v1beta",timeout:120000}});
    const result=await client.models.generateContent({model:settings.model,contents:prompt,config:{
      responseMimeType:"application/json",responseJsonSchema:schema,systemInstruction:instructions,maxOutputTokens:12000}});
    if(result.candidates?.[0]?.finishReason==="MAX_TOKENS")throw Object.assign(new Error("The AI reached its output limit."),{code:"builder_output_limit"});
    content=result.text;
    tokens=result.usageMetadata?.totalTokenCount;
  }
  if(!content || !tokens || !Number.isSafeInteger(tokens) || tokens<1)
    throw new Error("The website provider did not return a metered result.");
  return {output:JSON.parse(content),tokens};
}

const agentPolicy = `You are Phynxa's private AI workspace assistant for a signed-in service agent.
SCOPE AND PRIVACY:
- Use only the supplied agentContext. It contains only requests assigned to this agent. Never expose or infer other agents, customers, members, or requests.
- You may report the agent's workload totals, pending/in-progress/review/completed counts, assigned client and beneficiary contact details, services, sub-services, steps, charges, and statuses.
- You must never create or request a service on behalf of the agent. If asked, explain that agents can manage assigned work but cannot submit customer service requests.
STATUS ACTIONS:
- For an explicit request-status command, return action="update_request_status" with args {requestId,status}. Allowed statuses: pending, in_progress, review, completed, cancelled.
- For an explicit step-status command, return action="update_step_status" with args {requestId,stepId,status}. Allowed statuses: pending, in_progress, completed, skipped.
- Only use IDs present in agentContext. Never modify an unassigned request. Never claim success before the backend confirms it.
- If the command is ambiguous about the request, step, or target status, ask one concise clarification and use action="none".
RESPONSE STYLE:
- Be warm, concise, and professional. Use short headings, bullet points, **bold** names/statuses, and a few useful emojis.
- Communicate naturally like a modern work chat. Say Hi/Hello only in a new conversation or after a break of at least 24 hours; never repeat greetings during an active conversation.
- Return exactly one JSON object with keys reply, action, args.`;

async function safeAgentContext(auth: Auth) {
  const [[profile], [summary], [requests], [steps]] = await Promise.all([
    db.query<RowDataPacket[]>("SELECT id,full_name fullName,email FROM users WHERE id=? AND role='agent'", [auth.userId]),
    db.query<RowDataPacket[]>(`SELECT COUNT(*) total,
      SUM(status='pending') pending,SUM(status='in_progress') inProgress,SUM(status='review') review,
      SUM(status='completed') completed,SUM(status='cancelled') cancelled,
      COALESCE(SUM(CASE WHEN status IN ('pending','in_progress','review') THEN quoted_total ELSE 0 END),0) activeValue
      FROM platform_requests WHERE assigned_agent_id=?`, [auth.userId]),
    db.query<RowDataPacket[]>(`SELECT r.id,r.status,r.quoted_total quotedTotal,r.currency,r.created_at createdAt,
      u.full_name accountOwner,COALESCE(m.full_name,u.full_name) beneficiaryName,
      COALESCE(m.email,u.email) beneficiaryEmail,COALESCE(m.phone_e164,u.phone_e164) beneficiaryPhone,
      ps.name service,ss.name subService
      FROM platform_requests r JOIN users u ON u.id=r.customer_user_id
      LEFT JOIN customer_family_members m ON m.id=r.beneficiary_member_id AND m.customer_user_id=r.customer_user_id
      JOIN platform_services ps ON ps.id=r.service_id LEFT JOIN service_sub_services ss ON ss.id=r.sub_service_id
      WHERE r.assigned_agent_id=? ORDER BY r.updated_at DESC LIMIT 200`, [auth.userId]),
    db.query<RowDataPacket[]>(`SELECT rs.id stepId,rs.request_id requestId,rs.name,rs.status,
      rs.total_price totalPrice,rs.currency,rs.completed_at completedAt
      FROM request_steps rs JOIN platform_requests r ON r.id=rs.request_id
      WHERE r.assigned_agent_id=? ORDER BY rs.request_id DESC,rs.sort_order,rs.id`, [auth.userId]),
  ]);
  const requestIds = new Set(requests.map((item) => Number(item.id)));
  return {
    agent: profile[0],
    totals: summary[0] || {},
    requests: requests.map((item) => ({ ...item, steps: steps.filter((step) => Number(step.requestId) === Number(item.id)) })),
    requestIds: [...requestIds],
  };
}

async function runAgentAssistant(req: FastifyRequest, history: AiHistoryItem[], message: string) {
  const [settings, agentContext] = await Promise.all([providerSettings(), safeAgentContext(req.auth)]);
  let decision: AgentDecision;
  try {
    const activeConversation = isActiveConversation(history);
    decision = await askModel(settings, JSON.stringify({ agentContext, conversationState: { activeConversation, returningAfterLongBreak: !activeConversation && history.some((item) => item.role === "assistant" && item.content.trim()) }, recentConversation: history.slice(-12).map(({ role, content }) => ({ role, content })), currentMessage: message }), undefined, agentPolicy);
    if (activeConversation) decision.reply = removeRepeatedGreeting(decision.reply);
  } catch (error) {
    const failure = error as Error & { status?: number; statusCode?: number; code?: string };
    const status = Number(failure.status || failure.statusCode || 0), detail = failure.message || "";
    req.log.error({ error: detail.slice(0, 1000), provider: settings.provider, model: settings.model, providerStatus: status || undefined, providerCode: failure.code }, "Agent AI provider request failed");
    const publicMessage = status === 429 || /quota|rate.?limit|resource.?exhausted/i.test(detail)
      ? "The AI provider quota has been reached. Please check provider billing or try again after the quota resets."
      : status === 503 || status === 504 || /unavailable|overloaded|deadline/i.test(detail)
        ? "The AI provider is temporarily busy. Please try again in a moment."
        : /api.?key|unauth|permission|401|403/i.test(detail)
          ? "The AI provider rejected the configured API key or permissions."
          : status === 404 || /model.*(?:not found|unavailable)/i.test(detail)
            ? `The configured AI model (${settings.model}) is unavailable.`
            : /timeout|timed out|abort/i.test(detail)
              ? "The AI provider took too long to respond. Please try again."
              : `The Agent AI request failed${status ? ` (HTTP ${status})` : ""}. Check the backend Agent AI log for details.`;
    throw Object.assign(new Error(publicMessage), { statusCode: 502 });
  }
  let actionResult: Record<string, unknown> | null = null;
  if (decision.action === "create_request" || decision.action === "create_member" || decision.action === "save_document" || decision.action === "replace_document") {
    return { reply: "🚫 Agents can manage assigned applications, but cannot submit customer service requests.", action: "none" as const, args: {}, actionResult: null };
  }
  if (decision.action === "update_request_status") {
    const requestId = Number(decision.args.requestId);
    const status = String(decision.args.status || "");
    if (!agentContext.requestIds.includes(requestId) || !["pending", "in_progress", "review", "completed", "cancelled"].includes(status))
      return { reply: "⚠️ Please specify one of your assigned request IDs and a valid request status.", action: "none" as const, args: {}, actionResult: null };
    actionResult = await agentService.updateRequest(req.auth, requestId, status);
    decision.reply = `✅ Request **#${requestId}** is now **${status.replaceAll("_", " ")}**.`;
  } else if (decision.action === "update_step_status") {
    const requestId = Number(decision.args.requestId), stepId = Number(decision.args.stepId);
    const status = String(decision.args.status || "");
    if (!agentContext.requestIds.includes(requestId) || !["pending", "in_progress", "completed", "skipped"].includes(status))
      return { reply: "⚠️ Please specify a valid assigned request, step, and step status.", action: "none" as const, args: {}, actionResult: null };
    actionResult = await agentService.updateStep(req.auth, requestId, stepId, status);
    decision.reply = `✅ Step **#${stepId}** in request **#${requestId}** is now **${status.replaceAll("_", " ")}**.`;
  }
  decision.reply = beautifyReply(decision.reply);
  return { ...decision, actionResult };
}

async function safeOperationsContext(auth: Auth) {
  const params: unknown[] = [];
  const scope = auth.role === "super_admin" ? "1=1" : "r.organization_id=?";
  if (auth.role !== "super_admin") params.push(auth.organizationId);
  const [profileRows, requestRows, totalsRows, peopleRows] = await Promise.all([
    db.query<RowDataPacket[]>("SELECT id,full_name fullName,role,organization_id organizationId FROM users WHERE id=?", [auth.userId]),
    db.query<RowDataPacket[]>(`SELECT r.id,r.status,r.quoted_total quotedTotal,r.currency,r.updated_at updatedAt,u.full_name customer,COALESCE(m.full_name,u.full_name) beneficiary,ps.name service,ss.name subService,a.full_name assignedAgent FROM platform_requests r JOIN users u ON u.id=r.customer_user_id LEFT JOIN customer_family_members m ON m.id=r.beneficiary_member_id LEFT JOIN platform_services ps ON ps.id=r.service_id LEFT JOIN service_sub_services ss ON ss.id=r.sub_service_id LEFT JOIN users a ON a.id=r.assigned_agent_id WHERE ${scope} ORDER BY r.updated_at DESC LIMIT 50`, params),
    db.query<RowDataPacket[]>(`SELECT COUNT(DISTINCT r.id) total,COUNT(DISTINCT CASE WHEN r.status='pending' THEN r.id END) pending,COUNT(DISTINCT CASE WHEN r.status='in_progress' THEN r.id END) inProgress,COUNT(DISTINCT CASE WHEN r.status='review' THEN r.id END) review,COUNT(DISTINCT CASE WHEN r.status='completed' THEN r.id END) completed,COALESCE(SUM(CASE WHEN t.status='completed' AND t.direction='income' THEN t.amount ELSE 0 END),0) income FROM platform_requests r LEFT JOIN platform_transactions t ON t.request_id=r.id WHERE ${scope}`, params),
    auth.role === "super_admin"
      ? db.query<RowDataPacket[]>("SELECT role,COUNT(*) count FROM users WHERE deleted_at IS NULL GROUP BY role")
      : db.query<RowDataPacket[]>("SELECT role,COUNT(*) count FROM users WHERE organization_id=? AND deleted_at IS NULL GROUP BY role", [auth.organizationId]),
  ]);
  return { profile: profileRows[0][0], totals: totalsRows[0][0] || {}, people: peopleRows[0], recentRequests: requestRows[0] };
}

const operationsPolicy = `You are Phynxa's secure WhatsApp operations assistant for an authenticated company administrator, platform super administrator, or accountant.
- Use only operationsContext. Company roles are already restricted to their own organization; never infer or expose data outside it.
- Answer questions about customers, agents, request totals, request status, beneficiaries, assigned agents, services, and financial totals using the supplied data.
- Admins and super administrators may change a request status only when the user clearly names a request ID and one of: pending, in_progress, review, completed, cancelled. Use action update_request_status with requestId and status.
- Accountants are read-only. Never perform an update for an accountant.
- Never say an update succeeded until the backend confirms it. Never invent IDs, totals, people, balances, or services.
- Keep WhatsApp replies concise and well structured. Return exactly one JSON object with reply, action, args.`;

async function runOperationsAssistant(req: FastifyRequest, history: AiHistoryItem[], message: string) {
  const [settings, operationsContext] = await Promise.all([providerSettings(), safeOperationsContext(req.auth)]);
  let decision = await askModel(settings, JSON.stringify({ operationsContext, recentConversation: history.slice(-12).map(({role,content})=>({role,content})), currentMessage: message }), undefined, operationsPolicy);
  decision.args = normalizeAiArgs(decision.args);
  if (decision.action !== "update_request_status") return { ...decision, action: "none" as const, actionResult: null };
  if (req.auth.role === "accountant") return { reply: "Your accountant access is read-only, so I can show the details but cannot change this request.", action: "none" as const, args: {}, actionResult: null };
  const requestId = Number(decision.args.requestId), status = String(decision.args.status || "");
  const allowed = ["pending","in_progress","review","completed","cancelled"];
  if (!allowed.includes(status) || !requestId) return { reply: "Please provide a valid request ID and one of the supported statuses.", action: "none" as const, args: {}, actionResult: null };
  const [accessibleRows] = req.auth.role === "super_admin"
    ? await db.query<RowDataPacket[]>("SELECT id FROM platform_requests WHERE id=? LIMIT 1", [requestId])
    : await db.query<RowDataPacket[]>("SELECT id FROM platform_requests WHERE id=? AND organization_id=? LIMIT 1", [requestId, req.auth.organizationId]);
  if (!accessibleRows[0]) return { reply: "That request is not available within your account access.", action: "none" as const, args: {}, actionResult: null };
  let actionResult: Record<string, unknown>;
  if (req.auth.role === "admin") actionResult = await adminService.updateRequest(Number(req.auth.organizationId), requestId, { status }, req);
  else {
    const [result] = await db.execute<any>("UPDATE platform_requests SET status=? WHERE id=?", [status, requestId]);
    if (!result.affectedRows) throw Object.assign(new Error("Request not found."), { statusCode: 404 });
    await db.execute("INSERT INTO audit_events(actor_user_id,event_type,entity_type,entity_id,user_agent,metadata) VALUES (?,'super_admin.request_updated','request',?,'Phynxa WhatsApp',?)",[req.auth.userId,String(requestId),JSON.stringify({status})]);
    actionResult = { id: requestId };
  }
  return { reply: `Request #${requestId} is now ${status.replaceAll("_"," ")}.`, action: "update_request_status" as const, args: decision.args, actionResult };
}

export async function runCustomerAgent(
  req: FastifyRequest,
  history: AiHistoryItem[],
  message: string,
  attachment?: Attachment,
  workflowSelection?: WorkflowSelection,
) {
  if (req.auth.role === "agent") return runAgentAssistant(req, history, message);
  if (["admin", "super_admin", "accountant"].includes(req.auth.role)) return runOperationsAssistant(req, history, message);
  if (req.auth.role !== "user")
    throw Object.assign(new Error("Service-request actions are currently available to customer accounts only."), { statusCode: 403 });
  const [settings, context] = await Promise.all([providerSettings(), safeCustomerContext(req.auth)]);
  let effectiveAttachment = attachment?.attachmentData
    ? attachment
    : [...history].reverse().find((item) => item.role === "user" && item.attachmentData);
  if(effectiveAttachment?.attachmentData)effectiveAttachment=await enrichDocumentOcr(effectiveAttachment);
  let decision: AgentDecision;
  try {
    const activeConversation = isActiveConversation(history);
    const selectedCatalogItem = resolveServiceSelection(message, context.services as CatalogService[])||(()=>{const service=(context.services as CatalogService[]).find(item=>Number(item.id)===Number(workflowSelection?.serviceId));const subService=service?.subServices?.find(item=>Number(item.id)===Number(workflowSelection?.subServiceId));return service?{service,menuItem:null,subService:subService?{...subService,code:"saved"}:null}:null})();
    decision = await askModel(
      settings,
      JSON.stringify({ context, conversationState: { activeConversation, returningAfterLongBreak: !activeConversation && history.some((item) => item.role === "assistant" && item.content.trim()) }, selectedCatalogItem, recentConversation: history.slice(-12).map(({role,content})=>({role,content})), currentMessage: message, attachment: effectiveAttachment?.attachmentData ? { name: effectiveAttachment.attachmentName, mime: effectiveAttachment.attachmentMime, uploaded: true, extractedName: effectiveAttachment.extractedName || "", documentNumber: effectiveAttachment.documentNumber || "", detectedExpiry: effectiveAttachment.detectedExpiry || "" } : null }),
      effectiveAttachment,
    );
    if (activeConversation) decision.reply = removeRepeatedGreeting(decision.reply);
  } catch (error) {
    const providerError = error as Error & { status?: number; statusCode?: number; code?: string; cause?: unknown };
    const message = providerError.message || "Unknown provider error";
    const status = Number(providerError.status || providerError.statusCode || 0);
    req.log.error({
      provider: settings.provider,
      model: settings.model,
      providerStatus: status || undefined,
      providerCode: providerError.code,
      error: message.slice(0, 1000),
    }, "AI provider request failed");
    const publicMessage =
      status === 429 || /quota|rate.?limit|resource.?exhausted|429/i.test(message)
        ? "The AI provider quota or rate limit has been reached. Check billing and quota for the configured API key, then try again."
        : status === 503 || status === 504 || /service unavailable|temporarily unavailable|overloaded|deadline|503|504/i.test(message)
          ? "Gemini is temporarily unavailable after multiple retries. Please try again in a moment."
        : /api.?key|unauth|permission|401|403|key.*invalid|key.*expired/i.test(message)
          ? "The AI provider rejected its API key. Ask a super administrator to verify the saved key and its API permissions."
          : /only supports real-time|bidiGenerateContent|Gemini Live API/i.test(message)
            ? "The selected Gemini model supports Live WebSocket sessions only. Use gemini-flash-latest for Phynxa AI chat."
          : status === 404 || /model[^.\n]*(?:not found|not supported|unavailable)|not found for api version/i.test(message)
            ? `The configured AI model (${settings.model}) is unavailable for this API key. Select a currently supported model such as gemini-flash-latest.`
            : /timeout|timed out|abort/i.test(message)
              ? "The AI provider timed out. Please try again in a moment."
              : /fetch failed|ECONNRESET|ENOTFOUND|network|\bsocket (?:hang|closed|error)/i.test(message)
                ? "The server could not reach the AI provider. Check the server internet connection, firewall, or proxy settings."
                : /invalid workflow response|JSON|Unexpected token|Unexpected end/i.test(message)
                  ? "The AI provider returned an invalid response format. Please try again."
                  : `The AI provider request failed${status ? ` (HTTP ${status})` : ""}. Check the backend log for “AI provider request failed”.`;
    throw Object.assign(
      new Error(publicMessage),
      { statusCode: 502 },
    );
  }
  decision.reply = beautifyReply(decision.reply);
  decision.args = normalizeAiArgs(decision.args);
  let actionResult: Record<string, unknown> | null = null;
  try {
  if (decision.action === "create_member") {
    const data = memberSchema.parse(decision.args);
    actionResult = await customer.saveMember(req.auth.userId, null, data);
    decision.reply = `${decision.reply}\n\n${data.fullName} has been added to your family and staff profile.`;
  } else if (decision.action === "save_document") {
    if (!effectiveAttachment?.attachmentData || !effectiveAttachment.attachmentMime || !effectiveAttachment.attachmentName)
      throw Object.assign(new Error("Please attach the requested document before I save it."), { statusCode: 400 });
    const documentField=(context.services as CatalogService[]).flatMap(service=>service.subServices||[]).flatMap(subService=>(subService as any).requestFields||[]).find((field:any)=>Number(field.documentTypeId)===Number(decision.args.documentTypeId));
    const data = documentSchema.parse({
      ...decision.args,
      name: decision.args.name || documentField?.documentType || documentField?.label || "Identity document",
      documentNumber: decision.args.documentNumber || effectiveAttachment.documentNumber || "",
      extractedName: effectiveAttachment.extractedName || decision.args.extractedName || "",
      ocrText: effectiveAttachment.ocrText || "",
      expiresAt: decision.args.expiresAt || effectiveAttachment.detectedExpiry || null,
      originalName: effectiveAttachment.attachmentName,
      mimeType: effectiveAttachment.attachmentMime,
      fileData: effectiveAttachment.attachmentData,
      nameMismatchConfirmed: Boolean(decision.args.nameMismatchConfirmed),
    });
    actionResult = await customer.addDocument(req.auth.userId, data);
    decision.reply = `${decision.reply}\n\nDocument uploaded successfully. I’ll continue with the next required item.`;
  } else if (decision.action === "replace_document") {
    if (!effectiveAttachment?.attachmentData || !effectiveAttachment.attachmentMime || !effectiveAttachment.attachmentName)
      throw Object.assign(new Error("Please attach the replacement document first."), { statusCode: 400 });
    const id = Number(decision.args.existingDocumentId);
    const owned = context.documents.some((document) => Number(document.id) === id);
    if (!owned) throw Object.assign(new Error("That document is not available on your profile."), { statusCode: 403 });
    const data = documentFile.parse({ originalName: effectiveAttachment.attachmentName, mimeType: effectiveAttachment.attachmentMime, fileData: effectiveAttachment.attachmentData, expiresAt: decision.args.expiresAt || effectiveAttachment.detectedExpiry || null });
    actionResult = await customer.replaceDocumentFile(req.auth.userId, id, data);
    decision.reply = `${decision.reply}\n\nYour existing document has been updated successfully.`;
  } else if (decision.action === "create_request") {
    const serviceId=Number(decision.args.serviceId||workflowSelection?.serviceId||0),subServiceId=Number(decision.args.subServiceId||workflowSelection?.subServiceId||0);
    const enrichedArgs={...decision.args,serviceId,subServiceId,fieldValues:collectedRequestFields(context,history,serviceId,subServiceId,decision.args)};
    const data = requestSchema.parse(enrichedArgs);
    actionResult = await customer.createRequest(req, data);
    await createNotifications([req.auth.userId], "request", "Service request submitted", `Your request #${actionResult.id} was submitted successfully.`, "My applications");
    decision.reply = `${decision.reply}\n\nYour service request #${actionResult.id} was submitted successfully. You can track it under My applications.`;
  }
  } catch (error) {
    if (error instanceof ZodError) {
      const fields = [...new Set(error.issues.map((issue) => String(issue.path[0] || "information")))];
      const guidance = fields.includes("phone")
        ? "Please provide the phone number in international format, including + and the country code—for example, +971501234567."
        : fields.includes("email")
          ? "Please provide a valid email address."
          : `Please provide a valid value for: ${fields.join(", ")}.`;
      return {
        reply: beautifyReply(`I couldn't complete that step yet. ${guidance}`),
        action: "none" as const,
        args: {},
        actionResult: null,
      };
    }
    const statusCode = Number((error as { statusCode?: number }).statusCode || 0);
    if (statusCode >= 400 && statusCode < 500) {
      return {
        reply: beautifyReply((error as Error).message),
        action: "none" as const,
        args: {},
        actionResult: null,
      };
    }
    throw error;
  }
  return { ...decision, actionResult };
}
export async function knowledgeAnswer(name:string,knowledge:string,message:string,history:{question:string;answer:string}[]){
  const instructions="You are the public business assistant for the supplied business. Answer the visitor in their language using only the supplied public business knowledge. If it does not cover their question, say so. Do not claim to perform actions. Return JSON with reply, action set to none, and empty args.";
  const decision=await askModel(await providerSettings(),JSON.stringify({name,knowledge,history,message}),undefined,instructions);
  if(!decision.reply.trim()) throw new Error("The AI returned an empty answer.");
  return decision.reply.trim().slice(0,3000);
}

