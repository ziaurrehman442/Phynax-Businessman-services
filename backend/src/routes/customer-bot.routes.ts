import type {FastifyInstance} from "fastify";
import {readFile} from "node:fs/promises";
import {z} from "zod";
import type {RowDataPacket} from "mysql2/promise";
import {db} from "../database/pool.js";
import {authenticate} from "../middleware/auth.middleware.js";
import {connectCustomerBot} from "../services/whatsapp.service.js";
import {ensureBot,checkout,dashboard,problem,reconcile,respond} from "../services/customer-bot.service.js";

const settings=z.object({name:z.string().trim().min(1).max(100),knowledge:z.string().trim().max(20000),
 website:z.union([z.literal(""),z.url({protocol:/^https?$/}).max(255)]),web:z.boolean(),whatsapp:z.boolean(),text:z.boolean(),voice:z.boolean()})
 .refine(v=>!v.web||!!v.website,{message:"Enter the website address for your widget."})
 .refine(v=>!(v.web||v.whatsapp)||!!v.knowledge,{message:"Add knowledge before enabling a channel."});
export async function customerBotRoutes(app:FastifyInstance){
  const script=await readFile(new URL("../../public/customer-bot.js",import.meta.url),"utf8");
  app.get("/widget.js",async(_,res)=>res.header("Cross-Origin-Resource-Policy","cross-origin").type("application/javascript").send(script));
  app.post("/widget/:key/messages",{bodyLimit:20000,config:{rateLimit:{max:15,timeWindow:"1 minute"}}},async(req,res)=>{
    const {key}=z.object({key:z.uuid()}).parse(req.params);
    const origin=req.headers.origin;
    const [sites]=await db.query<RowDataPacket[]>("SELECT website FROM customer_bots WHERE widget_key=? AND web_enabled=1",[key]);
    if(!origin||sites[0]?.website!==origin)throw problem("Website is not enabled.",403);
    res.header("Access-Control-Allow-Origin",origin).header("Vary","Origin").header("Cache-Control","no-store");
    let body=req.body;
    if(typeof body==="string"){try{body=JSON.parse(body)}catch{throw problem("Invalid message.",400)}}
    const input=z.object({request:z.uuid(),conversation:z.uuid(),question:z.string().trim().min(1).max(4000)}).parse(body);
    return respond({...input,channel:"website",key,origin});
  });
  await app.register(async(owner)=>{
    owner.addHook("preHandler",authenticate);
    owner.addHook("preHandler",async(req)=>{if(req.auth.role!=="user")throw problem("Customer access required.",403)});
    owner.get("/",req=>dashboard(req.auth.userId));
    owner.put("/settings",async req=>{
      const s=settings.parse(req.body);
      await ensureBot(req.auth.userId);
      await db.execute("UPDATE customer_bots SET name=?,knowledge=?,website=?,web_enabled=?,wa_enabled=?,text_enabled=?,voice_enabled=? WHERE owner_id=?",[s.name,s.knowledge,s.website?new URL(s.website).origin:"",s.web,s.whatsapp,s.text,s.voice,req.auth.userId]);
      return {saved:true};
    });
    owner.post("/connect",async req=>{await ensureBot(req.auth.userId);return connectCustomerBot(req.auth)});
    owner.post("/checkout",req=>{const b=z.object({request:z.uuid(),returnPath:z.string().startsWith("/").max(512)}).parse(req.body);return checkout(req.auth.userId,b.request,b.returnPath)});
    owner.post("/confirm",async req=>{await reconcile(req.auth.userId,z.object({id:z.string().startsWith("cs_").max(255)}).parse(req.body).id);return {checked:true}});
    owner.get("/replies/:id/audio",async req=>{
      const {id}=z.object({id:z.coerce.number().int().positive()}).parse(req.params);
      const [rows]=await db.query<RowDataPacket[]>("SELECT audio FROM customer_bot_replies WHERE id=? AND owner_id=? AND status='ready' AND audio IS NOT NULL",[id,req.auth.userId]);
      if(!rows[0])throw problem("Recording unavailable.",404);
      return {audio:rows[0].audio};
    });
  });
}
