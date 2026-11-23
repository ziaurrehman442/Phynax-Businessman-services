import type { FastifyRequest } from "fastify";
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { db } from "../database/pool.js";
import { generateWhatsappReply, runCustomerAgent, transcribeCustomerVoice } from "./ai-agent.service.js";
import * as customer from "./customer.service.js";
import { createNotifications } from "./notification.service.js";

type MarketplaceItem={code:string;organizationId:number;organization:string;serviceId:number;service:string;subServiceId:number|null;subService:string|null};
async function marketplace(){
  const[rows]=await db.query<RowDataPacket[]>(`SELECT o.id organizationId,o.name organization,ps.id serviceId,ps.name service,ss.id subServiceId,ss.name subService FROM organizations o JOIN organization_services os ON os.organization_id=o.id AND os.status='active' JOIN platform_services ps ON ps.id=os.service_id AND ps.status='active' LEFT JOIN service_sub_services ss ON ss.service_id=ps.id AND ss.status='active' WHERE o.status='active' ORDER BY o.name,ps.name,ss.sort_order,ss.id`);
  let main=0,last="";const letters=new Map<string,number>(),items:MarketplaceItem[]=[],lines:string[]=[];
  for(const row of rows){const key=`${row.organizationId}:${row.serviceId}`;if(key!==last){main++;last=key;letters.set(key,0);lines.push(`${main}. ${row.service}`)}const letter=letters.get(key)||0;if(row.subServiceId){const code=`${main}${String.fromCharCode(97+letter)}`;letters.set(key,letter+1);lines.push(`   ${String.fromCharCode(97+letter)}. ${row.subService}`);items.push({code,organizationId:Number(row.organizationId),organization:String(row.organization),serviceId:Number(row.serviceId),service:String(row.service),subServiceId:Number(row.subServiceId),subService:String(row.subService)})}else items.push({code:String(main),organizationId:Number(row.organizationId),organization:String(row.organization),serviceId:Number(row.serviceId),service:String(row.service),subServiceId:null,subService:null})}
  return{items,menu:lines.join("\n").trim()};
}
async function linkUnassignedCustomer(userId:number,item:MarketplaceItem){const[ownership]=await db.query<RowDataPacket[]>("SELECT organization_id organizationId FROM client_ownerships WHERE client_user_id=? AND released_at IS NULL LIMIT 1",[userId]);if(ownership[0])return Number(ownership[0].organizationId)===item.organizationId;const[admins]=await db.query<RowDataPacket[]>("SELECT id FROM users WHERE organization_id=? AND role='admin' AND status='active' AND deleted_at IS NULL ORDER BY id LIMIT 1",[item.organizationId]);const[platformAdmins]=admins.length?[admins]:await db.query<RowDataPacket[]>("SELECT id FROM users WHERE role='super_admin' AND status='active' AND deleted_at IS NULL ORDER BY id LIMIT 1");const assignedBy=Number(platformAdmins[0]?.id||0);if(!assignedBy)return false;await db.execute("INSERT INTO client_ownerships(client_user_id,organization_id,assigned_by) VALUES (?,?,?)",[userId,item.organizationId,assignedBy]);await db.execute("UPDATE users SET organization_id=? WHERE id=? AND role='user'",[item.organizationId,userId]);return true}

async function completeWhatsappSignup(phone:string,conversation:RowDataPacket[]){
  const incoming=[...conversation].reverse().filter(item=>item.direction==="incoming").map(item=>String(item.body||"").trim());
  const email=incoming.map(value=>value.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0]).find(Boolean);
  const emailIndex=email?incoming.findIndex(value=>value.includes(email)): -1;
  const fullName=incoming.slice(Math.max(0,emailIndex+1)).find(value=>/^[\p{L}][\p{L} .'-]{2,159}$/u.test(value)&&value.trim().split(/\s+/).length>=2&&!/(service|hello|thanks|voice message)/i.test(value));
  if(!email||!fullName)return{userId:0,missing:!email?"email":"fullName" as const};
  const[existing]=await db.query<RowDataPacket[]>("SELECT id,phone_e164 phone FROM users WHERE email=? AND status<>'deleted' LIMIT 1",[email.toLowerCase()]);
  if(existing[0]){if(existing[0].phone&&String(existing[0].phone)!==phone)return{userId:0,missing:"conflict" as const};await db.execute("UPDATE users SET phone_e164=?,phone_verified_at=COALESCE(phone_verified_at,UTC_TIMESTAMP(6)) WHERE id=?",[phone,existing[0].id]);return{userId:Number(existing[0].id),missing:null}}
  const[result]=await db.execute<ResultSetHeader>("INSERT INTO users(role,full_name,email,phone_e164,phone_verified_at,status) VALUES ('user',?,?,?,?, 'active')",[fullName,email.toLowerCase(),phone,new Date()]);
  return{userId:Number(result.insertId),missing:null};
}

async function saveConversationState(accountId:number,phone:string,data:Record<string,unknown>){
  await db.execute<ResultSetHeader>(`INSERT INTO whatsapp_conversation_states(account_id,contact_phone,matched_user_id,email,full_name,organization_id,service_id,sub_service_id,beneficiary_type,stage,last_question,state_json)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE
    matched_user_id=COALESCE(VALUES(matched_user_id),matched_user_id),email=COALESCE(VALUES(email),email),full_name=COALESCE(VALUES(full_name),full_name),
    organization_id=COALESCE(VALUES(organization_id),organization_id),service_id=COALESCE(VALUES(service_id),service_id),sub_service_id=COALESCE(VALUES(sub_service_id),sub_service_id),
    beneficiary_type=COALESCE(VALUES(beneficiary_type),beneficiary_type),stage=VALUES(stage),last_question=COALESCE(VALUES(last_question),last_question),state_json=VALUES(state_json)`,
    [accountId,phone,data.userId||null,data.email||null,data.fullName||null,data.organizationId||null,data.serviceId||null,data.subServiceId||null,data.beneficiaryType||null,data.stage||"active",data.lastQuestion||null,JSON.stringify(data)] as any[]);
}

async function submitConfirmedRequest(req:FastifyRequest,userId:number,state:RowDataPacket,history:RowDataPacket[]){
  const serviceId=Number(state.service_id||0),subServiceId=Number(state.sub_service_id||0);if(!serviceId||!subServiceId)return null;
  const[existing]=await db.query<RowDataPacket[]>("SELECT id FROM platform_requests WHERE customer_user_id=? AND service_id=? AND sub_service_id=? AND created_at>=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 5 MINUTE) ORDER BY id DESC LIMIT 1",[userId,serviceId,subServiceId]);
  if(existing[0])return{id:Number(existing[0].id),duplicate:true};
  const chronological=[...history].reverse(),combined=chronological.map(item=>String(item.body||"")).join("\n");
  const[members]=await db.query<RowDataPacket[]>("SELECT id,full_name fullName FROM customer_family_members WHERE customer_user_id=? ORDER BY id DESC",[userId]);
  const member=members.find(item=>combined.toLowerCase().includes(String(item.fullName).toLowerCase()));
  const[fields]=await db.query<RowDataPacket[]>("SELECT id,label,field_type fieldType,document_type_id documentTypeId FROM sub_service_request_fields WHERE sub_service_id=? AND active=1 ORDER BY sort_order,id",[subServiceId]);
  const fieldValues=[] as Array<{fieldId:number;value?:string;documentId?:number}>;
  for(const field of fields){if(field.fieldType==="document"){const[docs]=await db.query<RowDataPacket[]>("SELECT id FROM request_documents WHERE customer_user_id=? AND document_type_id=? AND (? IS NULL OR member_id=?) ORDER BY id DESC LIMIT 1",[userId,field.documentTypeId,member?.id||null,member?.id||null]);if(docs[0])fieldValues.push({fieldId:Number(field.id),documentId:Number(docs[0].id)})}else{let value="";for(let index=0;index<chronological.length;index++){const item=chronological[index];if(!item)continue;if(item.direction==="outgoing"&&String(item.body||"").toLowerCase().includes(String(field.label).toLowerCase())&&/[?]|please provide|your choice/i.test(String(item.body||""))){const answer=chronological.slice(index+1).find(next=>next.direction==="incoming");if(answer)value=String(answer.body||"").trim()}}if(value)fieldValues.push({fieldId:Number(field.id),value})}}
  const result=await customer.createRequest(req,{serviceId,subServiceId,memberId:member?.id||null,fieldValues});
  await createNotifications([userId],"request","Service request submitted",`Your request #${result.id} was submitted successfully.`,"My applications");
  return{id:Number(result.id),duplicate:false};
}

export async function createWhatsappAiReply(input: {
  accountId: number;
  phone: string;
  userId?: number;
  message: string;
  name?: string;
  known: boolean;
  knowledge?: string;
  company?: string;
  attachment?: {
    attachmentName?: string;
    attachmentMime?: string;
    attachmentData?: string;
  };
}) {
  // Never infer a conversation from message text or a display name. Short
  // replies such as "yes" are common and previously allowed one customer's
  // workflow state to be loaded for a different customer.
  const [recent] = await db.query<RowDataPacket[]>(
    `SELECT wa.id accountId,? userId,? phone,wa.account_type accountType
       FROM whatsapp_accounts wa WHERE wa.id=? LIMIT 1`,
    [input.userId || null, input.phone, input.accountId],
  );
  const match = recent[0];
  const market=match?.accountType==="platform"?await marketplace():{items:[] as MarketplaceItem[],menu:""};
  const stateRows:RowDataPacket[]=match?(await db.query<RowDataPacket[]>("SELECT * FROM whatsapp_conversation_states WHERE account_id=? AND contact_phone=?",[match.accountId,match.phone]))[0]:[];
  const savedState:RowDataPacket=stateRows[0]||({} as RowDataPacket);
  const [conversation] = match
    ? await db.query<RowDataPacket[]>(
        "SELECT id,direction,body,attachment_name attachmentName,attachment_mime attachmentMime,attachment_data attachmentData,created_at createdAt FROM whatsapp_messages WHERE account_id=? AND contact_phone=? ORDER BY id DESC LIMIT 30",
        [match.accountId, match.phone],
      )
    : [[] as unknown as RowDataPacket[]];
  for(const item of conversation.filter(item=>item.direction==="incoming"&&String(item.body||"")==="[Voice message]"&&String(item.attachmentMime||"").startsWith("audio/")&&item.attachmentData).slice(0,8)){
    try{const transcript=await transcribeCustomerVoice(String(item.attachmentData),String(item.attachmentMime));if(transcript){item.body=transcript;await db.execute("UPDATE whatsapp_messages SET body=? WHERE id=?",[transcript,item.id])}}catch{/* Keep the playable voice message when transcription is unavailable. */}
  }
  const normalized=input.message.trim().toLowerCase();
  const incomingSelections=[normalized,...conversation.filter(item=>item.direction==="incoming").map(item=>String(item.body||"").trim().toLowerCase())];
  const mentions=(value:string,label:string)=>label.length>1&&new RegExp(`(?:^|\\b)${label.replace(/[.*+?^${}()|[\\]\\]/g,"\\$&")}(?:\\b|$)`,"i").test(value);
  const currentSelected=market.items.find(item=>item.code===normalized||item.subService?.toLowerCase()===normalized||`${item.service} ${item.subService||""}`.trim().toLowerCase()===normalized||(item.subService&&mentions(normalized,item.subService)));
  const conversationText=conversation.map(item=>String(item.body||"").trim().toLowerCase());
  const selected=currentSelected||market.items.find(item=>Number(item.subServiceId||0)===Number(savedState.sub_service_id||0))||market.items.find(item=>incomingSelections.some(value=>item.code===value||item.subService?.toLowerCase()===value||`${item.service} ${item.subService||""}`.trim().toLowerCase()===value||(item.subService&&mentions(value,item.subService))))||market.items.find(item=>item.subService&&conversationText.some(value=>mentions(value,item.subService!)));
  if(match?.accountType==="platform"&&!selected&&/(service|offer|available|catalog|what do you do)/i.test(input.message))return market.menu?`📋 *Available company services*\n\n${market.menu}\n\nReply with the code or service name, for example *1a*.`:"No active company services are currently registered.";
  let matchedUserId=Number(match?.userId||0);
  if(match?.accountType==="platform"&&!matchedUserId&&selected){const signup=await completeWhatsappSignup(String(match.phone),conversation);if(signup.missing==="email"){const reply=`You selected *${selected.subService||selected.service}*. To create and track the request, please send your email address.`;await saveConversationState(match.accountId,match.phone,{organizationId:selected.organizationId,serviceId:selected.serviceId,subServiceId:selected.subServiceId,stage:"awaiting_email",lastQuestion:reply});return reply}if(signup.missing==="fullName"){const reply=`Thanks. Please send your full name so I can finish your account and continue with *${selected.subService||selected.service}*.`;await saveConversationState(match.accountId,match.phone,{organizationId:selected.organizationId,serviceId:selected.serviceId,subServiceId:selected.subServiceId,stage:"awaiting_name",lastQuestion:reply});return reply}if(signup.missing==="conflict")return"That email already belongs to another verified account. Please sign in to Phynxa or provide a different email address.";matchedUserId=signup.userId;await db.execute("UPDATE whatsapp_messages SET matched_user_id=? WHERE account_id=? AND contact_phone=?",[matchedUserId,match.accountId,match.phone])}
  if (match?.accountType === "platform" && matchedUserId) {
    const [users] = await db.query<RowDataPacket[]>(
      "SELECT id,role,full_name fullName,email,organization_id organizationId FROM users WHERE id=? AND status='active' AND deleted_at IS NULL",
      [matchedUserId],
    );
    const user = users[0];
    if (user) {
      const[ownership]=user.role==="user"?await db.query<RowDataPacket[]>("SELECT organization_id organizationId FROM client_ownerships WHERE client_user_id=? AND released_at IS NULL LIMIT 1",[user.id]):[[] as RowDataPacket[]];
      if(user.role==="user"&&!ownership[0]&&!selected&&/(service|offer|available|catalog|help me)/i.test(input.message))return market.menu?`Here are the services currently registered by our companies:\n\n${market.menu}\n\nReply with the code or service name, for example **1a**.`:"No active company services are currently registered.";
      if(user.role==="user"&&selected)await linkUnassignedCustomer(Number(user.id),selected);
      await saveConversationState(match.accountId,match.phone,{userId:user.id,email:user.email,fullName:user.fullName,organizationId:selected?.organizationId||ownership[0]?.organizationId||user.organizationId,serviceId:selected?.serviceId||savedState.service_id,subServiceId:selected?.subServiceId||savedState.sub_service_id,beneficiaryType:/\b(myself|my self|for me)\b/i.test(input.message)?"self":savedState.beneficiary_type,stage:"service_workflow",lastUserMessage:input.message});
      const [history] = await db.query<RowDataPacket[]>(
        "SELECT direction,body,attachment_name attachmentName,attachment_mime attachmentMime,attachment_data attachmentData,created_at createdAt FROM whatsapp_messages WHERE account_id=? AND contact_phone=? ORDER BY id DESC LIMIT 30",
        [match.accountId, match.phone],
      );
      const req = {
        auth: {
          userId: Number(user.id),
          role: user.role,
          organizationId: user.organizationId
            ? Number(user.organizationId)
            : null,
        },
        log: {
          error: (...args: unknown[]) =>
            console.error("WhatsApp AI provider error", ...args),
          warn: (...args: unknown[]) =>
            console.warn("WhatsApp AI warning", ...args),
        },
        ip: "whatsapp",
        headers: { "user-agent": "Phynxa WhatsApp" },
      } as unknown as FastifyRequest;
      const persistedContext={selectedService:selected?{company:selected.organization,service:selected.service,subService:selected.subService}:null,beneficiary:savedState.beneficiary_type||null,stage:savedState.stage||"service_workflow",lastQuestion:savedState.last_question||null};
      const decision = await runCustomerAgent(
        req,
        [{role:"assistant",content:`Persistent WhatsApp workflow state: ${JSON.stringify(persistedContext)}. Continue from this state and never repeat a question already answered. Use the selected service from this state when the current message confirms or continues the workflow. Never claim that a request was submitted, processed, finalized, or that the team will be in touch unless the create_request action succeeds and returns a real request ID.`},...history
          .reverse()
          .slice(0, -1)
          .map((item) => ({
            role: item.direction === "incoming" ? "user" : "assistant",
            content: String(item.body),
            createdAt: item.createdAt,
            attachmentName:item.attachmentName,
            attachmentMime:item.attachmentMime,
            attachmentData:item.attachmentData,
          }))],
        input.message,
        input.attachment,
        {serviceId:Number(selected?.serviceId||savedState.service_id||0)||null,subServiceId:Number(selected?.subServiceId||savedState.sub_service_id||0)||null},
      );
      const firstName=String(input.name||"").trim().split(/\s+/)[0];
      if(firstName&&history.length<=1&&/^(hi|hello|hey)\b/i.test(input.message)&&!decision.reply.toLowerCase().includes(firstName.toLowerCase()))decision.reply=`Hi ${firstName}! ${decision.reply}`;
      const createdRequestId=decision.action==="create_request"&&decision.actionResult?.id?Number(decision.actionResult.id):null;
      await saveConversationState(match.accountId,match.phone,{userId:user.id,email:user.email,fullName:user.fullName,organizationId:selected?.organizationId||ownership[0]?.organizationId||user.organizationId,serviceId:selected?.serviceId||savedState.service_id,subServiceId:selected?.subServiceId||savedState.sub_service_id,beneficiaryType:/\b(myself|my self|for me)\b/i.test(input.message)?"self":savedState.beneficiary_type,stage:createdRequestId?"request_submitted":"service_workflow",requestId:createdRequestId||undefined,lastQuestion:decision.reply,lastUserMessage:input.message,lastAction:decision.action});
      return decision.reply.slice(0, 3000);
    }
  }
  return generateWhatsappReply({
    message: input.message,
    name: input.name || "",
    knownUser: input.known,
    knowledge: match?.accountType==="platform"?(market.menu?`REGISTERED COMPANY SERVICE CATALOG (the only services you may present):\n${market.menu}\nShow this complete hierarchy when asked about services. End with: Reply with the code or service name, for example 1a. Never invent a service.`:"No active company services are currently registered."):input.knowledge || "",
    company: input.company || "Phynxa",
    history: conversation
      .reverse()
      .slice(0, -1)
      .map((item) => ({
        role: item.direction === "incoming" ? "user" : "assistant",
        content: String(item.body),
      })),
    attachment: input.attachment,
  });
}
