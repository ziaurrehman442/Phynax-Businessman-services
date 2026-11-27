import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import type { RowDataPacket } from "mysql2/promise";
import { db } from "../database/pool.js";
import { decryptSecret } from "../utils/security.js";
import { builderState,editImage,jobInput,runBuilderJob,uploadInput,sharedPreview,layoutTemplates } from "../services/website-builder.service.js";
import {
  authenticate,
  requireSuperAdmin,
} from "../middleware/auth.middleware.js";
import {
  domainStatus,
  checkout,
  domainName,
  fail,
  offer,
  purchase,
  settle,
  configurations,
} from "../services/upmind.service.js";

export async function websitePreviewRoutes(app:FastifyInstance){
  app.get("/builder/previews/:token",async(req,reply)=>{
    reply.header("Cache-Control","private, no-store");
    const {token}=z.object({token:z.uuid()}).parse(req.params);
    const {page}=z.object({page:z.string().max(40).optional()}).parse(req.query);
    return sharedPreview(token,page);
  });
}
export async function webServicesRoutes(app: FastifyInstance) {
  app.addHook("preHandler", authenticate);
  const only = (role: string) => async (req: FastifyRequest) => {
    if (req.auth.role !== role) throw fail("Access denied.", 403);
  };
  const customer = { preHandler: only("user") };
  const admin = { preHandler: requireSuperAdmin };
  app.get("/builder",customer,req=>builderState(req.auth.userId));
  app.get("/builder/templates",customer,req=>layoutTemplates(z.object({before:z.coerce.number().int().positive().optional()}).parse(req.query).before));
  app.post("/builder/jobs",{...customer,config:{rateLimit:{max:12,timeWindow:"1 hour"}}},
    req=>runBuilderJob(req.auth.userId,jobInput.parse(req.body)));
  app.post("/builder/images",customer,req=>editImage(req.auth.userId,uploadInput.parse(req.body)));
  app.get("/offers", customer, async () => {
    const [rows] = await db.query(
      "SELECT id,kind,label,sku,price FROM web_offers WHERE enabled=1 ORDER BY kind,price",
    );
    return rows;
  });
  app.get("/search", customer, async (req) => {
    const { name } = z
      .object({ name: z.string().trim().toLowerCase().min(1).max(253) })
      .parse(req.query);
    const [rows] = await db.query<
      (RowDataPacket & {
        sku: string;
        id: number;
        price: number;
        label: string;
      })[]
    >(
      "SELECT id,sku,price,label FROM web_offers WHERE enabled=1 AND kind='domain' ORDER BY price",
    );
    const results = rows
      .map((row) => ({
        ...row,
        domain: domainName.parse(
          name.includes(".") ? name : name + "." + row.sku,
        ),
      }))
      .filter((row) => row.domain.split(".").slice(1).join(".") === row.sku);
    const checks = new Map<string, ReturnType<typeof domainStatus>>();
    return Promise.all(
      results.map(async (row) => {
        if (!checks.has(row.domain))
          checks.set(row.domain, domainStatus(row.domain));
        return { ...row, ...await checks.get(row.domain) };
      }),
    );
  });
  app.post("/orders", customer, (req) =>
    checkout(req.auth.userId, purchase.parse(req.body)),
  );
  app.get("/orders", customer, async (req) => {
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT i.uuid,i.label,i.kind,i.sku,i.domain,i.price,i.status,p.id orderId,p.contact_cipher,p.created_at createdAt,a.full_name agent,
   c.amount earned FROM web_purchase_items i JOIN web_purchases p ON p.id=i.purchase_id LEFT JOIN users a ON a.id=p.agent_id
   LEFT JOIN web_agent_commissions c ON c.item_uuid=i.uuid WHERE p.customer_id=? ORDER BY p.created_at DESC,i.kind`,
      [req.auth.userId],
    );
    return rows.map(({contact_cipher,...item})=>{
      const {name,email,nameservers}=JSON.parse(decryptSecret(contact_cipher));
      return {...item,name,email,nameservers};
    });
  });
  app.get("/commissions", { preHandler: only("agent") }, async (req) => {
    const [items] = await db.query<RowDataPacket[]>(
      `SELECT c.item_uuid uuid,c.amount,c.earned_at earnedAt,i.domain,i.label FROM web_agent_commissions c
  JOIN web_purchase_items i ON i.uuid=c.item_uuid WHERE c.agent_id=? ORDER BY c.earned_at DESC`,
      [req.auth.userId],
    );
    return {
      code: req.auth.userId,
      items,
      balance: items.reduce((n, r) => n + Math.round(r.amount * 100), 0) / 100,
    };
  });
  app.get("/admin/configurations", admin, configurations);
  app.get("/admin/offers", admin, async () => {
    const [rows] = await db.query(
      "SELECT * FROM web_offers ORDER BY kind,label",
    );
    return rows;
  });
  app.post("/admin/offers", admin, async (req) => {
    const data = offer.parse(req.body);
    await db.execute(
      `INSERT INTO web_offers(kind,label,configuration_id,provider_id,category_id,sku,price,commission_pct,enabled)
  VALUES(?,?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE label=VALUES(label),price=VALUES(price),commission_pct=VALUES(commission_pct),enabled=VALUES(enabled)`,
      [
        data.kind,
        data.label,
        data.configuration_id,
        data.provider_id,
        data.category_id,
        data.sku,
        data.price,
        data.commission_pct,
        data.enabled,
      ],
    );
    return { saved: true };
  });
  app.patch("/admin/configurations/:id", admin, async (req) => {
    const { id } = z
      .object({ id: z.string().min(1).max(100) })
      .parse(req.params);
    const { enabled } = z.object({ enabled: z.boolean() }).parse(req.body);
    await db.execute(
      "UPDATE web_offers SET enabled=? WHERE configuration_id=?",
      [enabled, id],
    );
    return { enabled };
  });
  app.get("/admin/orders", admin, async () => {
    const [rows] = await db.query(
      "SELECT i.uuid,i.domain,i.label,i.status,i.price FROM web_purchase_items i WHERE status IN ('paid','review') ORDER BY i.next_attempt",
    );
    return rows;
  });
  app.post("/admin/orders/:id/resolve", admin, async (req) => {
    const { id } = z.object({ id: z.uuid() }).parse(req.params);
    const { status } = z
      .object({ status: z.enum(["active", "refunded"]) })
      .parse(req.body);
    await settle(id, status, "review");
    return { status };
  });
}
