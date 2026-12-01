import { createHash,randomUUID } from "node:crypto";
import type {PoolConnection,RowDataPacket,ResultSetHeader} from "mysql2/promise";
import {db} from "../database/pool.js";
import {config} from "../config.js";
import {stripeGateway} from "./customer.service.js";
import {knowledgeAnswer,synthesizeCustomerReply} from "./ai-agent.service.js";

export const problem=(message:string,statusCode:number)=>Object.assign(new Error(message),{statusCode});
export async function ensureBot(owner:number){
  await db.execute("INSERT INTO customer_bots(owner_id,widget_key,knowledge) VALUES(?,?,'') ON DUPLICATE KEY UPDATE owner_id=VALUES(owner_id)",[owner,randomUUID()]);
}
async function credits(c:PoolConnection,owner:number){
  const [rows]=await c.query<RowDataPacket[]>(`SELECT
    (SELECT COUNT(*)*30 FROM customer_bot_packs WHERE owner_id=? AND status='paid')-
    CAST((SELECT COUNT(*) FROM customer_bot_replies WHERE owner_id=? AND (status='ready' OR created_at>UTC_TIMESTAMP()-INTERVAL 15 MINUTE)) AS SIGNED) credits`,[owner,owner]);
  return Number(rows[0]?.credits||0);
}
export async function dashboard(owner:number){
  await ensureBot(owner);
  const c=await db.getConnection();
  try{
    const [bots]=await c.query<RowDataPacket[]>("SELECT widget_key widgetKey,widget_color widgetColor,name,knowledge,website,web_enabled web,wa_enabled whatsapp,text_enabled text,voice_enabled voice FROM customer_bots WHERE owner_id=?",[owner]);
    const [wa]=await c.query<RowDataPacket[]>("SELECT id,status,qr_data qr,last_error error FROM whatsapp_accounts WHERE session_key=? AND owner_user_id=?",["customer-bot-"+owner,owner]);
    const [history]=await c.query<RowDataPacket[]>("SELECT id,channel,question,answer,audio IS NOT NULL hasAudio,created_at createdAt FROM customer_bot_replies WHERE owner_id=? AND status='ready' ORDER BY id DESC LIMIT 30",[owner]);
    const [pending]=await c.query<RowDataPacket[]>("SELECT session_id id FROM customer_bot_packs WHERE owner_id=? AND status='open'",[owner]);
    return {bot:bots[0],connection:wa[0]||null,credits:await credits(c,owner),history,pending:pending.map(p=>String(p.id))};
  }finally{c.release()}
}
export async function checkout(owner:number,requestId:string,returnPath:string){
  await ensureBot(owner);
  const {stripe}=await stripeGateway();
  const url=new URL(returnPath,config.APP_ORIGIN);
  if(url.origin!==new URL(config.APP_ORIGIN).origin)throw problem("Invalid return address.",400);
  const session=await stripe.checkout.sessions.create({mode:"payment",
    line_items:[{quantity:1,price_data:{currency:"usd",unit_amount:1000,product_data:{name:"30 AI agent replies"}}}],
    success_url:url.href,cancel_url:url.href,metadata:{purpose:"customer_bot_pack",owner:String(owner)}},{idempotencyKey:"bot-"+owner+"-"+requestId});
  await db.execute("INSERT IGNORE INTO customer_bot_packs(session_id,owner_id) VALUES(?,?)",[session.id,owner]);
  return {url:session.url};
}
export async function reconcile(owner:number,id:string){
  const [rows]=await db.query<RowDataPacket[]>("SELECT status FROM customer_bot_packs WHERE owner_id=? AND session_id=?",[owner,id]);
  if(!rows[0])throw problem("Purchase not found.",404);
  if(rows[0].status!=="open")return;
  const {stripe}=await stripeGateway();
  const s=await stripe.checkout.sessions.retrieve(id);
  if(s.metadata?.owner!==String(owner)||s.metadata?.purpose!=="customer_bot_pack"||s.currency!=="usd"||s.amount_total!==1000)throw problem("Payment details did not match.",409);
  const status=s.payment_status==="paid"?"paid":s.status==="expired"?"expired":"open";
  if(status!=="open")await db.execute("UPDATE customer_bot_packs SET status=? WHERE session_id=? AND status='open'",[status,id]);
}
let checkingPurchases=false;
let lastSession="";
export async function reconcileBotPurchases(){
  if(checkingPurchases)return;
  checkingPurchases=true;
  try{
    const [rows]=await db.query<RowDataPacket[]>("SELECT owner_id,session_id FROM customer_bot_packs WHERE status='open' AND session_id>? ORDER BY session_id LIMIT 20",[lastSession]);
    for(const row of rows){
      lastSession=row.session_id;
      try{await reconcile(row.owner_id,row.session_id)}
      catch{console.warn("AI agent payment verification deferred",row.session_id)}
    }
    if(rows.length<20)lastSession="";
  }finally{checkingPurchases=false}
}
type Input={channel:"website"|"whatsapp";owner?:number;key?:string;origin?:string;conversation:string;request:string;question:string};
type Reply={text:string|null;audio:string|null};
export async function respond(input:Input,deliver?:(reply:Reply)=>Promise<void>){
  const c=await db.getConnection();
  const hash=createHash("sha256").update(input.request).digest("hex");
  let id:number,bot:RowDataPacket;
  try{
    await c.beginTransaction();
    const [rows]=await c.query<RowDataPacket[]>("SELECT * FROM customer_bots WHERE "+(input.channel==="website"?"widget_key=?":"owner_id=?")+" FOR UPDATE",[input.key||input.owner]);
    if(!rows[0])throw problem("Assistant unavailable.",404);
    bot=rows[0];
    if(input.channel==="website" ? (!bot.web_enabled || !input.origin || input.origin!==bot.website) : !bot.wa_enabled)throw problem("This channel is disabled.",403);
    if(!bot.knowledge.trim()||(!bot.voice_enabled&&!bot.text_enabled))throw problem("Replies are paused.",409);
    await c.execute("DELETE FROM customer_bot_replies WHERE owner_id=? AND status='reserved' AND created_at<UTC_TIMESTAMP()-INTERVAL 15 MINUTE",[bot.owner_id]);
    const [previous]=await c.query<RowDataPacket[]>("SELECT * FROM customer_bot_replies WHERE owner_id=? AND channel=? AND conversation=? AND request_key=?",[bot.owner_id,input.channel,input.conversation,hash]);
    if(previous[0]){
      const r=previous[0];
      if(r.status!=="ready"||r.question!==input.question)throw problem("Reply is already in progress.",409);
      await c.commit();
      return {text:r.show_text?r.answer:null,audio:r.audio} as Reply;
    }
    if(await credits(c,bot.owner_id)<1)throw problem("The assistant has no message credits available.",402);
    const [result]=await c.execute<ResultSetHeader>("INSERT INTO customer_bot_replies(owner_id,channel,conversation,request_key,question,show_text) VALUES(?,?,?,?,?,?)",[bot.owner_id,input.channel,input.conversation,hash,input.question,bot.text_enabled]);
    id=result.insertId;
    await c.commit();
  }catch(e){await c.rollback();throw e}finally{c.release()}
  try{
    const [recent]=await db.query<RowDataPacket[]>("SELECT question,answer FROM customer_bot_replies WHERE owner_id=? AND channel=? AND conversation=? AND status='ready' ORDER BY id DESC LIMIT 8",[bot.owner_id,input.channel,input.conversation]);
    const answer=await knowledgeAnswer(bot.name,bot.knowledge,input.question,recent.reverse().map(r=>({question:r.question,answer:r.answer})));
    const audio=bot.voice_enabled?(await synthesizeCustomerReply(answer)).attachmentData:null;
    const reply={text:bot.text_enabled?answer:null,audio};
    const [saved]=await db.execute<ResultSetHeader>("UPDATE customer_bot_replies SET answer=?,audio=? WHERE id=? AND status=\'reserved\' AND created_at>UTC_TIMESTAMP()-INTERVAL 15 MINUTE",[answer,audio,id]);
    if(!saved.affectedRows)throw problem("The reply timed out. Please try again.",409);
    if(deliver)await deliver(reply);
    await db.execute("UPDATE customer_bot_replies SET status='ready' WHERE id=?",[id]);
    return reply;
  }catch(e){await db.execute("DELETE FROM customer_bot_replies WHERE id=? AND status='reserved'",[id]);throw e}
}
