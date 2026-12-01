import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { RowDataPacket } from "mysql2/promise";
import { db } from "../database/pool.js";
import { decryptSecret, encryptSecret } from "../utils/security.js";

export const fail = (message: string, statusCode = 409) =>
  Object.assign(new Error(message), { statusCode });
export const domainName = z
  .string()
  .trim()
  .toLowerCase()
  .max(253)
  .regex(/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/);
const contact = z.object({
  nameservers: z.array(domainName).min(2).max(4).optional(),
  name: z.string().trim().min(2).max(120),
  email: z.email().max(254),
  phone: z.string().regex(/^\+[1-9]\d{6,14}$/),
  address1: z.string().trim().min(2).max(200),
  city: z.string().trim().min(1).max(100),
  state: z.string().trim().max(100),
  postcode: z.string().trim().min(1).max(20),
  country_code: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/),
});
export const purchase = z
  .object({
    id: z.uuid(),
    domain: domainName,
    domainOffer: z.number().int().positive().nullable(),
    hostingOffer: z.number().int().positive().nullable(),
    total: z.number().positive(),
    referral: z.number().int().positive().nullable(),
    contact,
  })
  .refine((x) => x.domainOffer || x.hostingOffer);
async function upmind(
  path: string,
  body?: object,
  allowMissing = false,
  envelope = false,
) {
  if (!process.env.UPMIND_API_TOKEN)
    throw fail("Upmind has not been connected.", 503);
  const response = await fetch("https://api.upmind.io/api/admin/" + path, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: "Bearer " + process.env.UPMIND_API_TOKEN,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(20000),
    body: body ? JSON.stringify(body) : undefined,
  });
  if (allowMissing && response.status === 404) return null;
  if (response.status === 403) throw fail("Upmind denied access. Check the API token permissions for this operation.", 502);
  if (!response.ok)
    throw fail(
      "Upmind could not complete the request. Check the provider configuration.",
      502,
    );
  const json = await response.json();
  return envelope ? json : json.data;
}

async function collection(path: string) {
  const rows: any[] = [];
  const seen = new Set<string>();
  for (;;) {
    const page = await upmind(path + "&limit=100&offset=" + rows.length, undefined, false, true);
    if (!Array.isArray(page.data)) throw fail("Invalid Upmind catalogue response.", 502);
    for (const row of page.data) {
      if (!row.id || seen.has(row.id)) throw fail("Upmind pagination did not advance.", 502);
      seen.add(row.id);
      rows.push(row);
    }
    if (page.total != null ? rows.length >= Number(page.total) : page.data.length < 100) return rows;
    if (!page.data.length) throw fail("Incomplete Upmind catalogue.", 502);
  }
}

export async function configurations() {
  const all = await collection("provision/configurations?with=category,provider");
  return all.filter(c => c.enabled && c.enabled_for_setup && ["Web Hosting", "Domain Names"].includes(c.category?.name))
    .map(c => ({ id: String(c.id), name: String(c.name), provider_id: String(c.provider_id), category_id: String(c.category_id),
      provider: String(c.provider.name), category: String(c.category.name), preferred: !!c.category_default }));
}

export async function providerCatalog() {
  const [configs, products] = await Promise.all([configurations(), collection("products?with=prices,provision_field_values.blueprint_field&currency_code=AED")]);
  const groups = ["Domain Names", "Web Hosting"].map(category => {
    const matches = configs.filter(c => c.category === category);
    const defaults = matches.filter(c => c.preferred);
    const config = matches.length === 1 ? matches[0] : defaults.length === 1 ? defaults[0] : undefined;
    const kind = category === "Domain Names" ? "domain" as const : "hosting" as const;
    const packages = products.filter(p => matches.some(c => c.category_id === p.provision_category_id) || p.category?.name === category).map(p => {
      const fields = Array.isArray(p.provision_field_values) ? p.provision_field_values : [];
      const field = fields.find((f: any) => f.blueprint_field?.name === (kind === "domain" ? "tld" : "package_name"));
      const identifier = String(field?.value ?? (kind === "domain" && /^\./.test(p.name) ? p.name : "")).trim();
      const sku = kind === "domain" ? identifier.replace(/^\./, "").toLowerCase() : identifier;
      const now = Date.now();
      const rates = (Array.isArray(p.prices) ? p.prices : []).filter((r: any) =>
        r.available_for_clients && !r.deleted_at && (!r.from_datetime || Date.parse(r.from_datetime) <= now) &&
        (!r.to_datetime || Date.parse(r.to_datetime) > now) && r.price != null)
        .map((r: any) => ({months:Number(r.billing_cycle_months), currency:String(r.currency_code), amount:Number(r.price_discounted ?? r.price)}));
      const annual = [...new Set<number>(rates.filter((r: any) => r.currency === "AED" && r.months === 12).map((r: any) => r.amount))];
      const price = annual.length === 1 ? annual[0] : undefined;
      let issue = "";
      if (!config) issue = "Select an enabled default provider in Upmind.";
      else if (p.provision_category_id !== config.category_id || (p.provision_configuration_id && p.provision_configuration_id !== config.id) ||
        (p.provision_provider_id && p.provision_provider_id !== config.provider_id)) issue = "Link this product to " + config.provider + " in Upmind.";
      else if (!p.clients_can_order || !p.available_for_sales || p.hidden || p.hide_catalog) issue = "Customer ordering is disabled in Upmind.";
      else if (!sku || sku.length > 120 || (kind === "domain" && !/^[a-z]{2,63}(\.[a-z]{2,63})*$/.test(sku))) issue = "Set the provisioning " + (kind === "domain" ? "TLD" : "package identifier") + " in Upmind.";
      else if (!price || price <= 0 || !Number.isFinite(price)) issue = "Set an unambiguous annual AED price in Upmind.";
      return { productId:String(p.id), label:String(p.name).trim(), sku, kind, rates, price, issue };
    });
    for (const p of packages.filter(p => !p.issue && packages.filter(other => !other.issue && other.sku === p.sku).length > 1))
      p.issue = "Multiple products share this provisioning identifier in Upmind.";
    return {category, config, packages};
  });
  return groups;
}

// The wallet keeps numeric offer IDs. Resolve only current, orderable Upmind products to those IDs.
export async function liveOffers(groups?: Awaited<ReturnType<typeof providerCatalog>>, includeDisabled = false) {
  groups ??= await providerCatalog();
  const offers = [];
  for (const {config, packages} of groups) {
    if (!config) continue;
    for (const p of packages) {
      if (p.price === undefined || p.issue) continue;
      await db.execute(`INSERT INTO web_offers(kind,label,configuration_id,provider_id,category_id,sku,price,enabled)
        VALUES(?,?,?,?,?,?,?,1) ON DUPLICATE KEY UPDATE kind=VALUES(kind),label=VALUES(label),provider_id=VALUES(provider_id),
        category_id=VALUES(category_id),price=VALUES(price)`, [p.kind,p.label,config.id,config.provider_id,config.category_id,p.sku,p.price]);
      const [rows] = await db.execute<RowDataPacket[]>("SELECT id,enabled,commission_pct FROM web_offers WHERE configuration_id=? AND sku=?", [config.id,p.sku]);
      if (rows[0] && (includeDisabled || rows[0].enabled)) offers.push({enabled:!!rows[0].enabled,commission:Number(rows[0].commission_pct),productId:p.productId,id:Number(rows[0].id),kind:p.kind,sku:p.sku,label:p.label,price:p.price!,config});
    }
  }
  return offers;
}

type Provider = Awaited<ReturnType<typeof configurations>>[number];

export async function searchDomains(input: unknown) {
  const term = typeof input === "string" ? input.trim().toLowerCase() : "";
  const [sld, ...labels] = term.split(".");
  if (!sld || !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(sld) ||
      (labels.length > 0 && !domainName.safeParse(term).success))
    throw fail("Enter a name like nexa or a domain like nexa.com.", 400);

  const params = new URLSearchParams({sld, currency_code:"AED"});
  const extension = labels.join(".");
  if (extension) params.append("tlds[]", extension);
  const products = await collection("modules/web_hosting/domains/search?" + params);
  const matches = new Map<string, {domain:string;sku:string;available:boolean;premium:boolean}>();
  for (const product of products) {
    const sku = String(product.tld ?? "").toLowerCase().replace(/^\./, "");
    const domain = sld + "." + sku;
    if (!domainName.safeParse(domain).success || (extension && sku !== extension)) continue;
    if (typeof product.domain_available !== "boolean")
      throw fail("Upmind could not confirm domain availability. Please try again.", 502);
    const premium = product.is_premium === true;
    matches.set(domain, {domain,sku,available:product.domain_available,premium});
  }
  return [...matches.values()].sort((a,b) => Number(b.available) - Number(a.available) || a.domain.localeCompare(b.domain));
}

export async function domainStatus(domain: string, provider: Provider) {
  const [sld, ...extension] = domain.split(".");
  const request = await upmind("provision/requests?with=results", {
    uuid: randomUUID(), category_id: provider.category_id, provider_id: provider.provider_id,
    configuration_id: provider.id, function_name: "domainAvailabilityCheck",
    parameter_values: {sld, tlds: [extension.join(".")]}, dispatch_now: true, async: false,
  });
  const result = Array.isArray(request?.results) ? request.results.at(-1) : request?.results;
  const domains = result?.data?.domains;
  const row = Array.isArray(domains) && domains.find(d => d.domain?.toLowerCase() === domain);
  if (result?.status !== "ok" || typeof row?.can_register !== "boolean" || typeof row?.is_premium !== "boolean")
    throw fail("The Upmind registrar could not confirm domain availability.", 502);
  return {available:row.can_register && !row.is_premium, premium:row.is_premium};
}

export async function checkout(
  customer: number,
  input: z.infer<typeof purchase>,
) {
  const [existing] = await db.query<RowDataPacket[]>(
    "SELECT id FROM web_purchases WHERE id=? AND customer_id=?",
    [input.id, customer],
  );
  if (existing.length) return { id: input.id };
  if (!process.env.UPMIND_API_TOKEN)
    throw fail("Upmind has not been connected.", 503);
  const live = await liveOffers();
  const domainOffer = live.find(o => o.kind === "domain" && o.id === input.domainOffer);
  if ((input.domainOffer && (!domainOffer || input.domain.split(".").slice(1).join(".") !== domainOffer.sku)) ||
      (input.hostingOffer && !live.some(o => o.kind === "hosting" && o.id === input.hostingOffer)))
    throw fail("This Upmind package is no longer available.");
  if (domainOffer && !(await domainStatus(input.domain, domainOffer.config)).available)
    throw fail("This domain is no longer available at the listed price.");
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query("SELECT id FROM users WHERE id=? FOR UPDATE", [customer]);
    const [again] = await conn.query<RowDataPacket[]>(
      "SELECT id FROM web_purchases WHERE id=? AND customer_id=? FOR UPDATE",
      [input.id, customer],
    );
    if (again.length) {
      await conn.commit();
      return { id: input.id };
    }
    const [owners] = await conn.query<RowDataPacket[]>(
      "SELECT organization_id FROM client_ownerships WHERE client_user_id=? AND released_at IS NULL FOR UPDATE",
      [customer],
    );
    const org = owners[0]?.organization_id;
    if (!org) throw fail("Your account needs a company before checkout.");
    if (input.referral) {
      const [agent] = await conn.query<RowDataPacket[]>(
        "SELECT id FROM users WHERE id=? AND role='agent' AND organization_id=? AND status='active' AND deleted_at IS NULL",
        [input.referral, org],
      );
      if (!agent.length) throw fail("The agent referral code is invalid.");
    }
    const [items] = await conn.query<RowDataPacket[]>(
      "SELECT * FROM web_offers WHERE enabled=1 AND id IN (?,?) ORDER BY kind FOR UPDATE",
      [input.domainOffer, input.hostingOffer],
    );
    const extension = input.domain.split(".").slice(1).join(".");
    if (
      items.length !==
        Number(!!input.domainOffer) + Number(!!input.hostingOffer) ||
      items.some((i) =>
        i.kind === "domain"
          ? i.id !== input.domainOffer || i.sku !== extension
          : i.id !== input.hostingOffer,
      )
    )
      throw fail("This selection has changed. Search again.");
    if (items.some(i => !live.some(o => o.id === i.id && o.kind === i.kind && o.sku === i.sku && o.config.id === i.configuration_id && o.price === Number(i.price))))
      throw fail("The Upmind package or price changed. Refresh the offers before paying.");
    const total = items.reduce((sum, i) => sum + Math.round(i.price * 100), 0);
    if (total !== Math.round(input.total * 100))
      throw fail("The price changed. Refresh the offers before paying.");
    const [wallet] = await conn.query<RowDataPacket[]>(
      "SELECT COALESCE(SUM(IF(direction='income',amount,-amount)),0) balance FROM platform_transactions WHERE organization_id=? AND customer_user_id=? AND currency='AED' AND status='completed'",
      [org, customer],
    );
    if (Math.round(wallet[0]!.balance * 100) < total)
      throw fail("Add funds to your wallet before placing this order.");
    await conn.execute(
      "INSERT INTO web_purchases(id,customer_id,organization_id,agent_id,domain,contact_cipher) VALUES(?,?,?,?,?,?)",
      [
        input.id,
        customer,
        org,
        input.referral,
        input.domain,
        encryptSecret(JSON.stringify(input.contact)),
      ],
    );
    for (const i of items)
      await conn.execute(
        `INSERT INTO web_purchase_items(uuid,purchase_id,kind,domain,label,price,commission,configuration_id,provider_id,category_id,sku,next_attempt)
      VALUES(UUID(),?,?,?,?,?,ROUND(?*?/100,2),?,?,?,?,UTC_TIMESTAMP())`,
        [
          input.id,
          i.kind,
          input.domain,
          i.label,
          i.price,
          i.price,
          input.referral ? i.commission_pct : 0,
          i.configuration_id,
          i.provider_id,
          i.category_id,
          i.sku,
        ],
      );
    await conn.execute(
      `INSERT INTO platform_transactions(organization_id,customer_user_id,direction,payment_method,amount,currency,status,reference,description)
      VALUES(?,?,'subtraction','wallet',?,'AED','completed',?,?)`,
      [
        org,
        customer,
        total / 100,
        "WEB-" + input.id,
        "Domain and hosting purchase for " + input.domain,
      ],
    );
    await conn.commit();
    return { id: input.id };
  } catch (error) {
    await conn.rollback();
    if ((error as { code?: string }).code === "ER_DUP_ENTRY")
      throw fail("An order for this service already exists.");
    throw error;
  } finally {
    conn.release();
  }
}

export async function settle(
  uuid: string,
  outcome: "active" | "refunded",
  expected: "review" | "paid",
) {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query<RowDataPacket[]>(
      `SELECT i.*,p.agent_id,p.organization_id,p.customer_id FROM web_purchase_items i JOIN web_purchases p ON p.id=i.purchase_id WHERE uuid=? FOR UPDATE`,
      [uuid],
    );
    const row = rows[0];
    if (!row || row.status !== expected)
      throw fail("This order has already changed.");
    if (outcome === "active" && row.agent_id && row.commission > 0)
      await conn.execute(
        "INSERT INTO web_agent_commissions(item_uuid,agent_id,amount) VALUES(?,?,?)",
        [uuid, row.agent_id, row.commission],
      );
    if (outcome === "refunded")
      await conn.execute(
        `INSERT INTO platform_transactions(organization_id,customer_user_id,direction,payment_method,amount,currency,status,reference,description)
    VALUES(?,?,'income','wallet',?,'AED','completed',?,?)`,
        [
          row.organization_id,
          row.customer_id,
          row.price,
          "WEB-RETURN-" + uuid,
          "Returned payment for " + row.domain,
        ],
      );
    await conn.execute("UPDATE web_purchase_items SET status=? WHERE uuid=?", [
      outcome,
      uuid,
    ]);
    await conn.commit();
  } catch (error) {
    await conn.rollback();
    throw error;
  } finally {
    conn.release();
  }
}

export async function fulfillPaidItems() {
  if (!process.env.UPMIND_API_TOKEN) return;
  const [items] = await db.query<
    RowDataPacket[]
  >(`SELECT i.*,p.contact_cipher,p.customer_id,TIMESTAMPDIFF(SECOND,p.created_at,NOW()) age_seconds FROM web_purchase_items i JOIN web_purchases p ON p.id=i.purchase_id
 WHERE i.status='paid' AND i.next_attempt<=UTC_TIMESTAMP() AND (i.kind='domain' OR NOT EXISTS
 (SELECT 1 FROM web_purchase_items d WHERE d.purchase_id=i.purchase_id AND d.kind='domain' AND d.status IN ('paid','review'))) ORDER BY i.next_attempt LIMIT 10`);
  for (const item of items) {
    const [claim] = await db.execute<import("mysql2").ResultSetHeader>(
      "UPDATE web_purchase_items SET next_attempt=DATE_ADD(UTC_TIMESTAMP(),INTERVAL 2 MINUTE) WHERE uuid=? AND status='paid' AND next_attempt<=UTC_TIMESTAMP()",
      [item.uuid],
    );
    if (!claim.affectedRows) continue;
    try {
      if (item.kind === "hosting") {
        const [returned] = await db.query<RowDataPacket[]>(
          "SELECT uuid FROM web_purchase_items WHERE purchase_id=? AND kind='domain' AND status='refunded'",
          [item.purchase_id],
        );
        if (returned.length) {
          await settle(item.uuid, "refunded", "paid");
          continue;
        }
      }
      let request = await upmind(
        "provision/requests/" + item.uuid + "?with=results",
        undefined,
        true,
      );
      if (!request) {
        const {nameservers = ["ns1.dnsowl.com","ns2.dnsowl.com","ns3.dnsowl.com"], ...person} = JSON.parse(decryptSecret(item.contact_cipher));
        const registrant = { register: person };
        const parameters =
          item.kind === "domain"
            ? {
                sld: item.domain.split(".")[0],
                tld: item.sku,
                renew_years: 1,
                registrant,
                admin: registrant,
                billing: registrant,
                tech: registrant,
                nameservers: Object.fromEntries(nameservers.map((host:string,index:number)=>["ns"+(index+1),{host}])),
              }
            : {
                email: person.email,
                domain: item.domain,
                package_name: item.sku,
                customer_name: person.name,
                customer_reference: String(item.customer_id),
              };
        request = await upmind("provision/requests", {
          uuid: item.uuid,
          category_id: item.category_id,
          provider_id: item.provider_id,
          configuration_id: item.configuration_id,
          function_name: item.kind === "domain" ? "register" : "create",
          parameter_values: parameters,
          dispatch_now: true,
          async: true,
        });
      }
      const result = Array.isArray(request?.results)
        ? request.results.at(-1)
        : request?.results;
      if (result?.status === "ok") await settle(item.uuid, "active", "paid");
      if (result?.status === "error")
        await db.execute(
          "UPDATE web_purchase_items SET status='review' WHERE uuid=? AND status='paid'",
          [item.uuid],
        );
      if (!result && item.age_seconds > 3600)
        await db.execute(
          "UPDATE web_purchase_items SET status='review' WHERE uuid=? AND status='paid'",
          [item.uuid],
        );
    } catch {
      // An upstream timeout may follow a successful registration. Keep the same request UUID.
      if (item.age_seconds > 3600)
        await db.execute(
          "UPDATE web_purchase_items SET status='review' WHERE uuid=? AND status='paid'",
          [item.uuid],
        );
    }
  }
}
