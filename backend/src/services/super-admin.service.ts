import { storeImage, auditImages, storeBuilderImage, imageFolders, imageColumns } from "../database/images.js";
import type { FastifyRequest } from "fastify";
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { db } from "../database/pool.js";
import { hashPassword } from "../utils/security.js";
import { decryptSecret, encryptSecret } from "../utils/security.js";
import crypto from "node:crypto";
import { ZipArchive } from "archiver";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PassThrough } from "node:stream";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createNotifications } from "./notification.service.js";

type Page = {
  search: string;
  status?: string;
  role?: string;
  organizationId?: number;
  page: number;
  limit: number;
};
export async function createPlatformAccountant(data:any){try{const[result]=await db.execute<ResultSetHeader>("INSERT INTO users(organization_id,role,full_name,email,phone_e164,password_hash,email_verified_at,status) VALUES (?,'accountant',?,?,?,?,UTC_TIMESTAMP(6),'active')",[data.organizationId||null,data.fullName,data.email,data.phone||null,await hashPassword(data.password)]);return{id:result.insertId,scope:data.organizationId?"company":"phynxa"};}catch(error){if((error as any).code==="ER_DUP_ENTRY")throw Object.assign(new Error("This email is already registered."),{statusCode:409});throw error}}
export async function documentTypes() {
  const [items] = await db.query<RowDataPacket[]>(`SELECT dt.id,dt.organization_id organizationId,o.name organization,dt.name,dt.description,dt.requires_expiry requiresExpiry,dt.accepted_mime_types acceptedMimeTypes,dt.active FROM document_types dt LEFT JOIN organizations o ON o.id=dt.organization_id ORDER BY dt.organization_id IS NOT NULL,o.name,dt.name`);
  return { items: items.map((item) => ({ ...item, acceptedMimeTypes: String(item.acceptedMimeTypes).split(",") })) };
}
export async function createDocumentType(data: any, req: FastifyRequest) {
  const [result] = await db.execute<ResultSetHeader>(`INSERT INTO document_types(organization_id,name,description,requires_expiry,accepted_mime_types,active,created_by) VALUES (?,?,?,?,?,?,?)`, [data.organizationId || null,data.name,data.description || null,data.requiresExpiry,data.acceptedMimeTypes.join(","),data.active,req.auth.userId]);
  await audit(req,"super_admin.document_type_created","document_type",result.insertId,{ name:data.name, organizationId:data.organizationId || null });
  return { id: result.insertId };
}
export async function updateDocumentType(id: number, data: any, req: FastifyRequest) {
  const fields:string[]=[],values:any[]=[]; const map:Record<string,string>={organizationId:"organization_id",name:"name",description:"description",requiresExpiry:"requires_expiry",active:"active"};
  for(const [key,column] of Object.entries(map)) if(data[key]!==undefined){fields.push(`${column}=?`);values.push(data[key]===""?null:data[key]);}
  if(data.acceptedMimeTypes){fields.push("accepted_mime_types=?");values.push(data.acceptedMimeTypes.join(","));}
  values.push(id); await db.execute(`UPDATE document_types SET ${fields.join(",")} WHERE id=?`,values); await audit(req,"super_admin.document_type_updated","document_type",id,data); return {id};
}
async function audit(
  req: FastifyRequest,
  event: string,
  entityType: string,
  entityId: string | number,
  metadata: object = {},
) {
  await db.execute(
    "INSERT INTO audit_events (actor_user_id,event_type,entity_type,entity_id,user_agent,metadata) VALUES (?,?,?,?,?,?)",
    [
      req.auth.userId,
      event,
      entityType,
      String(entityId),
      req.headers["user-agent"]?.slice(0, 512) ?? null,
      JSON.stringify(await auditImages(metadata)),
    ],
  );
}
export async function overview() {
  const [[orgs], [users], [services], [events], [requestRows]] =
    await Promise.all([
      db.query<RowDataPacket[]>(
        "SELECT COUNT(*) total,SUM(status='active') active FROM organizations",
      ),
      db.query<RowDataPacket[]>(
        "SELECT role,COUNT(*) total FROM users WHERE deleted_at IS NULL GROUP BY role",
      ),
      db.query<RowDataPacket[]>(
        "SELECT COUNT(*) total,SUM(status='active') active FROM platform_services",
      ),
      db.query<RowDataPacket[]>(
        "SELECT ae.id,ae.event_type,ae.entity_type,ae.entity_id,ae.created_at,u.full_name actor FROM audit_events ae LEFT JOIN users u ON u.id=ae.actor_user_id ORDER BY ae.id DESC LIMIT 8",
      ),
      db.query<RowDataPacket[]>(
        "SELECT DATE_FORMAT(created_at,'%Y-%m-%d') day,COUNT(*) count FROM platform_requests WHERE created_at>=DATE_SUB(UTC_DATE(),INTERVAL 6 DAY) GROUP BY DATE_FORMAT(created_at,'%Y-%m-%d') ORDER BY day",
      ),
    ]);
  const counts = Object.fromEntries(
    users.map((r) => [r.role, Number(r.total)]),
  );
  const requestsByDay = new Map(
    requestRows.map((row) => [String(row.day), Number(row.count)]),
  );
  const dailyRequests = Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setUTCHours(0, 0, 0, 0);
    date.setUTCDate(date.getUTCDate() - (6 - index));
    const day = date.toISOString().slice(0, 10);
    return { date: day, count: requestsByDay.get(day) ?? 0 };
  });
  return {
    metrics: {
      companies: Number(orgs[0]?.total ?? 0),
      activeCompanies: Number(orgs[0]?.active ?? 0),
      customers: counts.user ?? 0,
      agents: counts.agent ?? 0,
      admins: counts.admin ?? 0,
      services: Number(services[0]?.total ?? 0),
      activeServices: Number(services[0]?.active ?? 0),
    },
    dailyRequests,
    recentEvents: events,
  };
}
export async function organizations(q: Page) {
  const offset = (q.page - 1) * q.limit;
  const where: string[] = [];
  const values: unknown[] = [];
  if (q.search) {
    where.push("(o.name LIKE ? OR o.slug LIKE ? OR p.email LIKE ?)");
    const s = `%${q.search}%`;
    values.push(s, s, s);
  }
  if (q.status && ["active", "suspended"].includes(q.status)) {
    where.push("o.status=?");
    values.push(q.status);
  }
  const clause = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const [rows] = await db.query<RowDataPacket[]>(
    `SELECT o.id,o.name,o.slug,o.status,o.created_at,p.email,p.phone_e164 phone,p.country_code countryCode,p.address,COUNT(DISTINCT CASE WHEN u.role='admin' THEN u.id END) admins,COUNT(DISTINCT CASE WHEN co.released_at IS NULL THEN co.client_user_id END) clients,COUNT(DISTINCT CASE WHEN u.role='agent' THEN u.id END) agents FROM organizations o LEFT JOIN organization_profiles p ON p.organization_id=o.id LEFT JOIN users u ON u.organization_id=o.id AND u.deleted_at IS NULL LEFT JOIN client_ownerships co ON co.organization_id=o.id ${clause} GROUP BY o.id ORDER BY o.id DESC LIMIT ? OFFSET ?`,
    [...values, q.limit, offset],
  );
  const [count] = await db.query<RowDataPacket[]>(
    `SELECT COUNT(*) total FROM organizations o LEFT JOIN organization_profiles p ON p.organization_id=o.id ${clause}`,
    values,
  );
  return { items: rows, total: Number(count[0]?.total ?? 0), page: q.page };
}
export async function createOrganization(data: any, req: FastifyRequest) {
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [org] = await connection.execute<ResultSetHeader>(
      "INSERT INTO organizations (name,slug,status) VALUES (?,? ,'active')",
      [data.name, data.slug],
    );
    await connection.execute(
      "INSERT INTO organization_profiles (organization_id,email,phone_e164,country_code,address) VALUES (?,?,?,?,?)",
      [
        org.insertId,
        data.email || null,
        data.phone || null,
        data.countryCode || null,
        data.address || null,
      ],
    );
    const passwordHash = await hashPassword(data.adminPassword);
    const [admin] = await connection.execute<ResultSetHeader>(
      "INSERT INTO users (organization_id,role,full_name,email,password_hash,email_verified_at,status) VALUES (?,'admin',?,?,?,UTC_TIMESTAMP(6),'active')",
      [org.insertId, data.adminName, data.adminEmail, passwordHash],
    );
    await connection.commit();
    await audit(
      req,
      "super_admin.organization_created",
      "organization",
      org.insertId,
      { adminUserId: admin.insertId },
    );
    return { id: org.insertId };
  } catch (e) {
    await connection.rollback();
    if ((e as any)?.code === "ER_DUP_ENTRY")
      throw Object.assign(
        new Error("Organization slug or administrator email already exists."),
        { statusCode: 409 },
      );
    throw e;
  } finally {
    connection.release();
  }
}
export async function updateOrganization(
  id: number,
  data: any,
  req: FastifyRequest,
) {
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    if (data.name !== undefined || data.status !== undefined) {
      const sets: string[] = [];
      const vals: any[] = [];
      if (data.name !== undefined) {
        sets.push("name=?");
        vals.push(data.name);
      }
      if (data.status !== undefined) {
        sets.push("status=?");
        vals.push(data.status);
      }
      if (sets.length)
        await connection.execute(
          `UPDATE organizations SET ${sets.join(",")} WHERE id=?`,
          [...vals, id],
        );
    }
    await connection.execute(
      "INSERT INTO organization_profiles (organization_id,email,phone_e164,country_code,address) VALUES (?,?,?,?,?) ON DUPLICATE KEY UPDATE email=VALUES(email),phone_e164=VALUES(phone_e164),country_code=VALUES(country_code),address=VALUES(address)",
      [
        id,
        data.email ?? null,
        data.phone ?? null,
        data.countryCode ?? null,
        data.address ?? null,
      ],
    );
    if (data.status === "suspended")
      await connection.execute(
        "UPDATE users SET status='suspended',token_version=token_version+1 WHERE organization_id=?",
        [id],
      );
    await connection.commit();
    await audit(
      req,
      "super_admin.organization_updated",
      "organization",
      id,
      data,
    );
    return { id };
  } catch (e) {
    await connection.rollback();
    throw e;
  } finally {
    connection.release();
  }
}
export async function users(q: Page) {
  const offset = (q.page - 1) * q.limit;
  const where = ["u.deleted_at IS NULL"];
  const values: unknown[] = [];
  if (q.search) {
    where.push("(u.full_name LIKE ? OR u.email LIKE ? OR u.phone_e164 LIKE ?)");
    const s = `%${q.search}%`;
    values.push(s, s, s);
  }
  if (q.role && ["super_admin", "admin", "agent", "accountant", "user"].includes(q.role)) {
    where.push("u.role=?");
    values.push(q.role);
  }
  if (q.status && ["active", "pending", "suspended"].includes(q.status)) {
    where.push("u.status=?");
    values.push(q.status);
  }
  if (q.organizationId) {
    where.push("(u.organization_id=? OR co.organization_id=?)");
    values.push(q.organizationId, q.organizationId);
  }
  const clause = `WHERE ${where.join(" AND ")}`;
  const [rows] = await db.query<RowDataPacket[]>(
    `SELECT u.id,u.full_name fullName,u.email,u.phone_e164 phone,u.role,u.status,u.organization_id organizationId,o.name organizationName,co.assigned_agent_id assignedAgentId,a.full_name assignedAgent,p.avatar_data avatarData,u.created_at createdAt,u.last_login_at lastLoginAt FROM users u LEFT JOIN client_ownerships co ON co.client_user_id=u.id AND co.released_at IS NULL LEFT JOIN organizations o ON o.id=COALESCE(u.organization_id,co.organization_id) LEFT JOIN users a ON a.id=co.assigned_agent_id LEFT JOIN user_profiles p ON p.user_id=u.id ${clause} ORDER BY u.id DESC LIMIT ? OFFSET ?`,
    [...values, q.limit, offset],
  );
  const [count] = await db.query<RowDataPacket[]>(
    `SELECT COUNT(DISTINCT u.id) total FROM users u LEFT JOIN client_ownerships co ON co.client_user_id=u.id AND co.released_at IS NULL ${clause}`,
    values,
  );
  return { items: rows, total: Number(count[0]?.total ?? 0), page: q.page };
}
export async function updateUser(id: number, data: any, req: FastifyRequest) {
  const sets: string[] = [];
  const values: any[] = [];
  if (data.status !== undefined) {
    sets.push("status=?", "token_version=token_version+1");
    values.push(data.status);
  }
  if (data.organizationId !== undefined) {
    sets.push("organization_id=?");
    values.push(data.organizationId);
  }
  if (data.role !== undefined) {
    sets.push("role=?");
    values.push(data.role);
  }
  if (sets.length)
    await db.execute(
      `UPDATE users SET ${sets.join(",")} WHERE id=? AND role<>\'super_admin\'`,
      [...values, id],
    );
  await audit(req, "super_admin.user_updated", "user", id, data);
  return { id };
}

async function allocationAgent(agentId: number) {
  const [rows] = await db.query<RowDataPacket[]>(
    "SELECT id,organization_id organizationId FROM users WHERE id=? AND role='agent' AND deleted_at IS NULL",
    [agentId],
  );
  if (!rows[0]?.organizationId)
    throw Object.assign(new Error("Select an agent attached to a company."), { statusCode: 400 });
  return rows[0];
}

export async function agentServiceAllocations(agentId: number) {
  const agent = await allocationAgent(agentId), org = Number(agent.organizationId);
  const [services] = await db.query<RowDataPacket[]>(
    `SELECT ps.id,ps.name FROM platform_services ps
     LEFT JOIN organization_services os ON os.service_id=ps.id AND os.organization_id=?
     WHERE ps.status='active' AND (ps.organization_id=? OR (ps.organization_id IS NULL AND os.status='active')) ORDER BY ps.name`,
    [org, org],
  );
  for (const service of services) {
    const [subs] = await db.query<RowDataPacket[]>(
      `SELECT ss.id,ss.name,COUNT(st.id) stepCount FROM service_sub_services ss
       LEFT JOIN sub_service_steps st ON st.sub_service_id=ss.id AND st.status='active'
       WHERE ss.service_id=? AND ss.status='active' GROUP BY ss.id,ss.name,ss.sort_order ORDER BY ss.sort_order,ss.id`,
      [service.id],
    );
    service.subServices = subs;
  }
  const [selected] = await db.query<RowDataPacket[]>(
    "SELECT sub_service_id subServiceId FROM agent_service_allocations WHERE organization_id=? AND agent_user_id=? AND active=TRUE",
    [org, agentId],
  );
  return { organizationId: org, available: services, subServiceIds: selected.map((row) => Number(row.subServiceId)) };
}

export async function saveAgentServiceAllocations(agentId: number, subServiceIds: number[], req: FastifyRequest) {
  const agent = await allocationAgent(agentId), org = Number(agent.organizationId), unique = [...new Set(subServiceIds)];
  const cx = await db.getConnection();
  try {
    await cx.beginTransaction();
    let allowed: RowDataPacket[] = [];
    if (unique.length) {
      const placeholders = unique.map(() => "?").join(",");
      [allowed] = await cx.query<RowDataPacket[]>(
        `SELECT ss.id,ss.service_id serviceId FROM service_sub_services ss
         JOIN platform_services ps ON ps.id=ss.service_id
         LEFT JOIN organization_services os ON os.service_id=ps.id AND os.organization_id=?
         WHERE ss.id IN (${placeholders}) AND ss.status='active' AND ps.status='active'
           AND (ps.organization_id=? OR (ps.organization_id IS NULL AND os.status='active'))`,
        [org, ...unique, org],
      );
      if (allowed.length !== unique.length)
        throw Object.assign(new Error("One or more selected services do not belong to the agent's company."), { statusCode: 400 });
    }
    await cx.execute("DELETE FROM agent_service_allocations WHERE organization_id=? AND agent_user_id=?", [org, agentId]);
    for (const row of allowed)
      await cx.execute("INSERT INTO agent_service_allocations(organization_id,agent_user_id,service_id,sub_service_id,assigned_by) VALUES (?,?,?,?,?)", [org, agentId, row.serviceId, row.id, req.auth.userId]);
    await cx.commit();
    await audit(req, "super_admin.agent_services_updated", "user", agentId, { organizationId: org, subServiceIds: unique });
    return { agentId, subServiceIds: unique };
  } catch (error) {
    await cx.rollback();
    throw error;
  } finally {
    cx.release();
  }
}
export async function assignOwnership(
  clientId: number,
  data: { organizationId: number; agentId?: number | null },
  req: FastifyRequest,
) {
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [clients] = await connection.query<RowDataPacket[]>(
      "SELECT role,status FROM users WHERE id=? AND deleted_at IS NULL FOR UPDATE",
      [clientId],
    );
    if (clients[0]?.role !== "user" || clients[0]?.status === "deleted")
      throw Object.assign(
        new Error("Only an active customer account can be assigned."),
        { statusCode: 400 },
      );
    const [orgs] = await connection.query<RowDataPacket[]>(
      "SELECT status FROM organizations WHERE id=? FOR UPDATE",
      [data.organizationId],
    );
    if (orgs[0]?.status !== "active")
      throw Object.assign(new Error("The selected company is unavailable."), {
        statusCode: 400,
      });
    if (data.agentId) {
      const [agents] = await connection.query<RowDataPacket[]>(
        "SELECT role,organization_id,status FROM users WHERE id=? FOR UPDATE",
        [data.agentId],
      );
      if (
        agents[0]?.role !== "agent" ||
        Number(agents[0]?.organization_id) !== data.organizationId ||
        agents[0]?.status !== "active"
      )
        throw Object.assign(
          new Error(
            "The selected agent does not belong to this active company.",
          ),
          { statusCode: 400 },
        );
    }
    await connection.execute(
      "UPDATE client_ownerships SET released_at=UTC_TIMESTAMP(6) WHERE client_user_id=? AND released_at IS NULL",
      [clientId],
    );
    await connection.execute(
      "INSERT INTO client_ownerships (client_user_id,organization_id,assigned_agent_id,assigned_by) VALUES (?,?,?,?)",
      [clientId, data.organizationId, data.agentId ?? null, req.auth.userId],
    );
    await connection.commit();
    await audit(req, "super_admin.client_assigned", "user", clientId, data);
    return { clientId };
  } catch (e) {
    await connection.rollback();
    throw e;
  } finally {
    connection.release();
  }
}
export async function services() {
  const [rows] = await db.query<RowDataPacket[]>(
    "SELECT ps.id,ps.organization_id organizationId,o.name organizationName,ps.name,ps.name_ar nameAr,ps.name_fr nameFr,ps.name_ur nameUr,ps.description,ps.image_data imageData,ps.status,ps.created_at createdAt,ps.updated_at updatedAt FROM platform_services ps LEFT JOIN organizations o ON o.id=ps.organization_id ORDER BY ps.id DESC",
  );
  return { items: rows };
}
export async function createService(data: any, req: FastifyRequest) {
  try {
    const [r] = await db.execute<ResultSetHeader>(
      "INSERT INTO platform_services (organization_id,name,name_ar,name_fr,name_ur,description,image_data,status,created_by) VALUES (?,?,?,?,?,?,?,?,?)",
      [
        data.organizationId,
        data.name,
        data.nameAr || null,
        data.nameFr || null,
        data.nameUr || null,
        data.description || null,
        await storeImage(data.imageData, "catalog"),
        data.status,
        req.auth.userId,
      ],
    );
    await audit(req, "super_admin.service_created", "service", r.insertId);
    return { id: r.insertId };
  } catch (e) {
    if ((e as any)?.code === "ER_DUP_ENTRY")
      throw Object.assign(
        new Error("A service with this name already exists."),
        { statusCode: 409 },
      );
    throw e;
  }
}
export async function updateService(
  id: number,
  data: any,
  req: FastifyRequest,
) {
  const map: any = {
    organizationId: "organization_id",
    name: "name",
    nameAr: "name_ar",
    nameFr: "name_fr",
    nameUr: "name_ur",
    description: "description",
    imageData: "image_data",
    status: "status",
  };
  const sets: string[] = [];
  const values: any[] = [];
  for (const [key, value] of Object.entries(data)) {
    sets.push(`${map[key]}=?`);
    values.push(key === "imageData" ? await storeImage(value as string, "catalog") : value || null);
  }
  await db.execute(
    `UPDATE platform_services SET ${sets.join(",")} WHERE id=?`,
    [...values, id],
  );
  await audit(req, "super_admin.service_updated", "service", id, data);
  return { id };
}
export async function deleteService(id: number, req: FastifyRequest) {
  const [rows] = await db.query<RowDataPacket[]>(
    "SELECT name,organization_id organizationId FROM platform_services WHERE id=?",
    [id],
  );
  if (!rows[0])
    throw Object.assign(new Error("Service not found."), { statusCode: 404 });
  await audit(req, "super_admin.service_deleted", "service", id, {
    name: rows[0].name,
    organizationId: rows[0].organizationId,
  });
  await db.execute("DELETE FROM platform_services WHERE id=?", [id]);
}
export async function serviceHierarchy(serviceId: number) {
  const [service] = await db.query<RowDataPacket[]>(
    "SELECT id,name,description,image_data imageData,status FROM platform_services WHERE id=?",
    [serviceId],
  );
  if (!service[0])
    throw Object.assign(new Error("Service not found."), { statusCode: 404 });
  const [subs] = await db.query<RowDataPacket[]>(
    "SELECT id,name,name_ar nameAr,name_fr nameFr,name_ur nameUr,description,image_data imageData,status,sort_order sortOrder FROM service_sub_services WHERE service_id=? ORDER BY sort_order,id",
    [serviceId],
  );
  for (const sub of subs) {
    const [steps] = await db.query<RowDataPacket[]>(
      "SELECT id,name,description,government_fee governmentFee,company_fee companyFee,vat,total_price totalPrice,currency,status,sort_order sortOrder FROM sub_service_steps WHERE sub_service_id=? ORDER BY sort_order,id",
      [sub.id],
    );
    sub.steps = steps;
    const [requestFields] = await db.query<RowDataPacket[]>(
      "SELECT id,label,field_type fieldType,placeholder,options_json options,document_type_id documentTypeId,active,sort_order sortOrder FROM sub_service_request_fields WHERE sub_service_id=? ORDER BY sort_order,id",
      [sub.id],
    );
    sub.requestFields = requestFields.map((field) => ({
      ...field,
      options: Array.isArray(field.options) ? field.options : JSON.parse(String(field.options || "[]")),
      active: Boolean(field.active),
    }));
  }
  return { service: service[0], subServices: subs };
}
export async function saveServiceHierarchy(
  serviceId: number,
  data: any,
  req: FastifyRequest,
) {
  const cx = await db.getConnection();
  try {
    await cx.beginTransaction();
    const [exists] = await cx.query<RowDataPacket[]>(
      "SELECT id FROM platform_services WHERE id=? FOR UPDATE",
      [serviceId],
    );
    if (!exists[0])
      throw Object.assign(new Error("Service not found."), { statusCode: 404 });
    const keepSubs: number[] = [];
    for (const sub of data.subServices) {
      let subId = Number(sub.id || 0);
      if (subId) {
        const [r] = await cx.execute<ResultSetHeader>(
          "UPDATE service_sub_services SET name=?,name_ar=?,name_fr=?,name_ur=?,description=?,image_data=?,status=?,sort_order=? WHERE id=? AND service_id=?",
          [
            sub.name,
            sub.nameAr || null,
            sub.nameFr || null,
            sub.nameUr || null,
            sub.description || null,
            await storeImage(sub.imageData, "catalog"),
            sub.status,
            sub.sortOrder,
            subId,
            serviceId,
          ],
        );
        if (!r.affectedRows)
          throw Object.assign(new Error("Invalid sub-service."), {
            statusCode: 400,
          });
      } else {
        const [r] = await cx.execute<ResultSetHeader>(
          "INSERT INTO service_sub_services(service_id,name,name_ar,name_fr,name_ur,description,image_data,status,sort_order) VALUES (?,?,?,?,?,?,?,?,?)",
          [
            serviceId,
            sub.name,
            sub.nameAr || null,
            sub.nameFr || null,
            sub.nameUr || null,
            sub.description || null,
            await storeImage(sub.imageData, "catalog"),
            sub.status,
            sub.sortOrder,
          ],
        );
        subId = r.insertId;
      }
      keepSubs.push(subId);
      const keepFields: number[] = [];
      for (const field of sub.requestFields || []) {
        let fieldId = Number(field.id || 0);
        const values = [field.label, field.fieldType, field.placeholder || null, JSON.stringify(field.options || []), field.documentTypeId || null, field.active, field.sortOrder];
        if (fieldId) {
          const [result] = await cx.execute<ResultSetHeader>(
            "UPDATE sub_service_request_fields SET label=?,field_type=?,placeholder=?,options_json=?,document_type_id=?,active=?,sort_order=? WHERE id=? AND sub_service_id=?",
            [...values, fieldId, subId],
          );
          if (!result.affectedRows) throw Object.assign(new Error("Invalid request field."), { statusCode: 400 });
        } else {
          const [result] = await cx.execute<ResultSetHeader>(
            "INSERT INTO sub_service_request_fields(sub_service_id,label,field_type,placeholder,options_json,document_type_id,active,sort_order) VALUES (?,?,?,?,?,?,?,?)",
            [subId, ...values],
          );
          fieldId = result.insertId;
        }
        keepFields.push(fieldId);
      }
      if (keepFields.length)
        await cx.query("DELETE FROM sub_service_request_fields WHERE sub_service_id=? AND id NOT IN (?)", [subId, keepFields]);
      else
        await cx.execute("DELETE FROM sub_service_request_fields WHERE sub_service_id=?", [subId]);
      const keepSteps: number[] = [];
      for (const step of sub.steps) {
        let stepId = Number(step.id || 0);
        const total =
          Number(step.totalPrice) ||
          Number(step.governmentFee) +
            Number(step.companyFee) +
            Number(step.vat);
        if (stepId) {
          const [r] = await cx.execute<ResultSetHeader>(
            "UPDATE sub_service_steps SET name=?,description=?,government_fee=?,company_fee=?,vat=?,total_price=?,currency=?,status=?,sort_order=? WHERE id=? AND sub_service_id=?",
            [
              step.name,
              step.description || null,
              step.governmentFee,
              step.companyFee,
              step.vat,
              total,
              step.currency,
              step.status,
              step.sortOrder,
              stepId,
              subId,
            ],
          );
          if (!r.affectedRows)
            throw Object.assign(new Error("Invalid service step."), {
              statusCode: 400,
            });
        } else {
          const [r] = await cx.execute<ResultSetHeader>(
            "INSERT INTO sub_service_steps(sub_service_id,name,description,government_fee,company_fee,vat,total_price,currency,status,sort_order) VALUES (?,?,?,?,?,?,?,?,?,?)",
            [
              subId,
              step.name,
              step.description || null,
              step.governmentFee,
              step.companyFee,
              step.vat,
              total,
              step.currency,
              step.status,
              step.sortOrder,
            ],
          );
          stepId = r.insertId;
        }
        keepSteps.push(stepId);
      }
      if (keepSteps.length)
        await cx.query(
          "DELETE FROM sub_service_steps WHERE sub_service_id=? AND id NOT IN (?)",
          [subId, keepSteps],
        );
      else
        await cx.execute(
          "DELETE FROM sub_service_steps WHERE sub_service_id=?",
          [subId],
        );
    }
    if (keepSubs.length)
      await cx.query(
        "DELETE FROM service_sub_services WHERE service_id=? AND id NOT IN (?)",
        [serviceId, keepSubs],
      );
    else
      await cx.execute("DELETE FROM service_sub_services WHERE service_id=?", [
        serviceId,
      ]);
    await cx.commit();
    await audit(
      req,
      "super_admin.service_hierarchy_updated",
      "service",
      serviceId,
      { subServices: data.subServices.length },
    );
    return serviceHierarchy(serviceId);
  } catch (e) {
    await cx.rollback();
    throw e;
  } finally {
    cx.release();
  }
}
export async function auditEvents(q: Page) {
  const offset = (q.page - 1) * q.limit;
  const search = q.search
    ? `WHERE ae.event_type LIKE ? OR u.full_name LIKE ?`
    : "";
  const values = q.search ? [`%${q.search}%`, `%${q.search}%`] : [];
  const [rows] = await db.query<RowDataPacket[]>(
    `SELECT ae.id,ae.event_type eventType,ae.entity_type entityType,ae.entity_id entityId,ae.metadata,ae.created_at createdAt,u.full_name actor,u.email actorEmail FROM audit_events ae LEFT JOIN users u ON u.id=ae.actor_user_id ${search} ORDER BY ae.id DESC LIMIT ? OFFSET ?`,
    [...values, q.limit, offset],
  );
  const [count] = await db.query<RowDataPacket[]>(
    `SELECT COUNT(*) total FROM audit_events ae LEFT JOIN users u ON u.id=ae.actor_user_id ${search}`,
    values,
  );
  return { items: rows, total: Number(count[0]?.total ?? 0), page: q.page };
}
const defaultSettings = {
  maintenanceMode: false,
  allowPublicSignup: true,
  defaultLanguage: "en",
  supportEmail: "support@phynxa.com",
};
export async function getSettings() {
  const [rows] = await db.query<RowDataPacket[]>(
    "SELECT setting_value value FROM platform_settings WHERE setting_key='general'",
  );
  const value = rows[0]?.value;
  return typeof value === "string"
    ? JSON.parse(value)
    : (value ?? defaultSettings);
}
export async function saveSettings(data: any, req: FastifyRequest) {
  await db.execute(
    "INSERT INTO platform_settings (setting_key,setting_value,updated_by) VALUES ('general',?,?) ON DUPLICATE KEY UPDATE setting_value=VALUES(setting_value),updated_by=VALUES(updated_by)",
    [JSON.stringify(data), req.auth.userId],
  );
  await audit(req, "super_admin.settings_updated", "platform", "general", data);
  return data;
}

export async function aiSettings() {
  const [rows] = await db.query<RowDataPacket[]>(
    "SELECT setting_value value,updated_at updatedAt FROM platform_settings WHERE setting_key='ai_provider'",
  );
  const raw = rows[0]?.value;
  const value = typeof raw === "string" ? JSON.parse(raw) : raw || {};
  const configuredModel = String(value.model || "gpt-4.1-mini");
  const compatibleModel = value.provider === "gemini" &&
    (["gemini-2.5-flash-lite", "gemini-3.5-flash-lite"].includes(configuredModel) || /(?:^|[-_.])live(?:[-_.]|$)/i.test(configuredModel))
      ? "gemini-flash-latest"
      : configuredModel;
  return {
    enabled: value.enabled === true || value.enabled === 1 || value.enabled === "true",
    provider: value.provider || "openai",
    model: compatibleModel,
    hasApiKey: Boolean(value.apiKeyCiphertext),
    ttsProvider: value.ttsProvider || "default",
    hasElevenLabsApiKey: Boolean(value.elevenLabsApiKeyCiphertext),
    elevenLabsVoiceId: value.elevenLabsVoiceId || "",
    elevenLabsModel: value.elevenLabsModel || "eleven_multilingual_v2",
    updatedAt: rows[0]?.updatedAt || null,
  };
}

export async function saveAiSettings(
  data: { enabled: boolean; provider: "openai" | "gemini"; model: string; apiKey?: string;ttsProvider:"default"|"elevenlabs";elevenLabsApiKey?:string;elevenLabsVoiceId?:string;elevenLabsModel?:string },
  req: FastifyRequest,
) {
  const [rows] = await db.query<RowDataPacket[]>(
    "SELECT setting_value value FROM platform_settings WHERE setting_key='ai_provider'",
  );
  const raw = rows[0]?.value;
  const current = typeof raw === "string" ? JSON.parse(raw) : raw || {};
  const apiKeyCiphertext = data.apiKey
    ? encryptSecret(data.apiKey)
    : current.apiKeyCiphertext;
  const elevenLabsApiKeyCiphertext=data.elevenLabsApiKey?encryptSecret(data.elevenLabsApiKey):current.elevenLabsApiKeyCiphertext;
  if (data.enabled && !apiKeyCiphertext)
    throw Object.assign(new Error("Add an API key before enabling the AI assistant."), { statusCode: 400 });
  if(data.ttsProvider==="elevenlabs"&&(!elevenLabsApiKeyCiphertext||!data.elevenLabsVoiceId?.trim()))
    throw Object.assign(new Error("Add an ElevenLabs API key and Voice ID before enabling ElevenLabs voice."),{statusCode:400});
  const compatibleModel = data.provider === "gemini" &&
    (["gemini-2.5-flash-lite", "gemini-3.5-flash-lite"].includes(data.model) || /(?:^|[-_.])live(?:[-_.]|$)/i.test(data.model))
      ? "gemini-flash-latest"
      : data.model;
  const value = {
    enabled: data.enabled,
    provider: data.provider,
    model: compatibleModel,
    apiKeyCiphertext,
    ttsProvider:data.ttsProvider,
    elevenLabsApiKeyCiphertext,
    elevenLabsVoiceId:data.elevenLabsVoiceId?.trim()||current.elevenLabsVoiceId||"",
    elevenLabsModel:data.elevenLabsModel?.trim()||"eleven_multilingual_v2",
  };
  await db.execute(
    "INSERT INTO platform_settings(setting_key,setting_value,updated_by) VALUES ('ai_provider',?,?) ON DUPLICATE KEY UPDATE setting_value=VALUES(setting_value),updated_by=VALUES(updated_by)",
    [JSON.stringify(value), req.auth.userId],
  );
  const saved = await aiSettings();
  const expectedModel = compatibleModel;
  if (saved.enabled !== data.enabled || saved.provider !== data.provider || saved.model !== expectedModel)
    throw Object.assign(new Error("The AI provider settings could not be verified after saving."), { statusCode: 500 });
  await audit(req, "super_admin.ai_provider_updated", "platform", "ai_provider", {
    enabled: data.enabled,
    provider: data.provider,
    model: data.model,
    keyChanged: Boolean(data.apiKey),
    ttsProvider:data.ttsProvider,
    elevenLabsKeyChanged:Boolean(data.elevenLabsApiKey),
  });
  return saved;
}

export async function analytics() {
  const [[totals], [methods], [trend], [requests], [agents]] =
    await Promise.all([
      db.query<RowDataPacket[]>(
        `SELECT COALESCE(SUM(CASE WHEN status='completed' AND direction='income' THEN amount ELSE 0 END),0) totalIncome,COALESCE(SUM(CASE WHEN status='completed' AND payment_method='cash' AND direction='income' THEN amount ELSE 0 END),0) cash,COALESCE(SUM(CASE WHEN status='completed' AND payment_method='wallet' AND direction='income' THEN amount ELSE 0 END),0) walletIncome,COALESCE(SUM(CASE WHEN status='completed' AND payment_method='gateway' AND direction='income' THEN amount ELSE 0 END),0) gateway,COALESCE(SUM(CASE WHEN status='completed' AND direction IN ('subtraction','refund') THEN amount ELSE 0 END),0) subtractions FROM platform_transactions`,
      ),
      db.query<RowDataPacket[]>(
        `SELECT payment_method method,COALESCE(SUM(amount),0) amount,COUNT(*) count FROM platform_transactions WHERE status='completed' AND direction='income' GROUP BY payment_method`,
      ),
      db.query<RowDataPacket[]>(
        `SELECT DATE_FORMAT(created_at,'%Y-%m') month,COALESCE(SUM(CASE WHEN direction='income' AND status='completed' THEN amount ELSE 0 END),0) income,COALESCE(SUM(CASE WHEN direction IN ('subtraction','refund') AND status='completed' THEN amount ELSE 0 END),0) deductions,COUNT(*) transactions FROM platform_transactions WHERE created_at>=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 11 MONTH) GROUP BY DATE_FORMAT(created_at,'%Y-%m') ORDER BY month`,
      ),
      db.query<RowDataPacket[]>(
        `SELECT status,COUNT(*) count FROM platform_requests GROUP BY status`,
      ),
      db.query<RowDataPacket[]>(
        `SELECT u.id,u.full_name name,COUNT(r.id) total,SUM(r.status='completed') completed,SUM(r.status IN ('pending','in_progress','review')) active FROM users u LEFT JOIN platform_requests r ON r.assigned_agent_id=u.id WHERE u.role='agent' AND u.deleted_at IS NULL GROUP BY u.id ORDER BY active DESC,total DESC LIMIT 10`,
      ),
    ]);
  const t: any = totals[0] ?? {};
  return {
    wallet: {
      totalIncome: Number(t.totalIncome ?? 0),
      cash: Number(t.cash ?? 0),
      walletIncome: Number(t.walletIncome ?? 0),
      gateway: Number(t.gateway ?? 0),
      subtractions: Number(t.subtractions ?? 0),
      balance: Number(t.totalIncome ?? 0) - Number(t.subtractions ?? 0),
      currency: "AED",
    },
    paymentMethods: methods,
    transactionTrend: trend,
    requestStatuses: requests,
    agentWorkload: agents,
  };
}
export async function transactions(q: Page) {
  const offset = (q.page - 1) * q.limit;
  const where: string[] = [];
  const values: any[] = [];
  if (q.search) {
    where.push(
      "(t.reference LIKE ? OR t.description LIKE ? OR u.full_name LIKE ?)",
    );
    const s = `%${q.search}%`;
    values.push(s, s, s);
  }
  const clause = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const [rows] = await db.query<RowDataPacket[]>(
    `SELECT t.id,t.direction,t.payment_method paymentMethod,t.amount,t.currency,t.status,t.reference,t.description,t.created_at createdAt,u.full_name customer,o.name organization FROM platform_transactions t LEFT JOIN users u ON u.id=t.customer_user_id LEFT JOIN organizations o ON o.id=t.organization_id ${clause} ORDER BY t.id DESC LIMIT ? OFFSET ?`,
    [...values, q.limit, offset],
  );
  const [count] = await db.query<RowDataPacket[]>(
    `SELECT COUNT(*) total FROM platform_transactions t LEFT JOIN users u ON u.id=t.customer_user_id ${clause}`,
    values,
  );
  return { items: rows, total: Number(count[0]?.total ?? 0), page: q.page };
}
export async function createTransaction(data: any, req: FastifyRequest) {
  const [result] = await db.execute<ResultSetHeader>(
    `INSERT INTO platform_transactions (organization_id,customer_user_id,direction,payment_method,amount,currency,status,reference,description) VALUES (?,?,?,?,?,?,\'completed\',?,?)`,
    [
      data.organizationId ?? null,
      data.customerUserId ?? null,
      data.direction,
      data.paymentMethod,
      data.amount,
      data.currency,
      data.reference || null,
      data.description || null,
    ],
  );
  await audit(
    req,
    "super_admin.transaction_recorded",
    "transaction",
    result.insertId,
    {
      direction: data.direction,
      paymentMethod: data.paymentMethod,
      amount: data.amount,
      currency: data.currency,
    },
  );
  await notifySuperAdmins(
    "payment",
    "Transaction recorded",
    `${data.currency} ${Number(data.amount).toFixed(2)} was recorded through ${data.paymentMethod}.`,
    "Transactions",
  );
  return { id: result.insertId };
}
export async function notifications(userId: number) {
  const [rows] = await db.query<RowDataPacket[]>(
    "SELECT id,type,title,message,link,read_at readAt,created_at createdAt FROM platform_notifications WHERE user_id=? ORDER BY id DESC LIMIT 100",
    [userId],
  );
  const unread = rows.filter((r) => !r.readAt).length;
  return { items: rows, unread };
}
export async function markNotification(userId: number, id: number) {
  await db.execute(
    "UPDATE platform_notifications SET read_at=COALESCE(read_at,UTC_TIMESTAMP(6)) WHERE id=? AND user_id=?",
    [id, userId],
  );
  return { id };
}
async function notifySuperAdmins(
  type: Parameters<typeof createNotifications>[1],
  title: string,
  message: string,
  link: string | null = null,
) {
  const [users] = await db.query<RowDataPacket[]>(
    "SELECT id FROM users WHERE role='super_admin' AND status='active' AND deleted_at IS NULL",
  );
  await createNotifications(users.map((user) => Number(user.id)), type, title, message, link);
}
export async function gateway() {
  const [rows] = await db.query<RowDataPacket[]>(
    "SELECT gateway,enabled,mode,publishable_key publishableKey,secret_ciphertext secretCiphertext,webhook_ciphertext webhookCiphertext,updated_at updatedAt FROM payment_gateway_settings WHERE gateway='stripe'",
  );
  const r = rows[0];
  return r
    ? {
        gateway: "stripe",
        enabled: Boolean(r.enabled),
        mode: r.mode,
        publishableKey: r.publishableKey ?? "",
        hasSecret: Boolean(r.secretCiphertext),
        hasWebhookSecret: Boolean(r.webhookCiphertext),
        updatedAt: r.updatedAt,
      }
    : {
        gateway: "stripe",
        enabled: false,
        mode: "test",
        publishableKey: "",
        hasSecret: false,
        hasWebhookSecret: false,
      };
}
export async function saveGateway(data: any, req: FastifyRequest) {
  const current = await gateway();
  if (
    data.enabled &&
    (!data.publishableKey || (!data.secretKey && !(current as any).hasSecret))
  )
    throw Object.assign(
      new Error(
        "Stripe publishable and secret keys are required before enabling the gateway.",
      ),
      { statusCode: 400 },
    );
  await db.execute(
    `INSERT INTO payment_gateway_settings (gateway,enabled,mode,publishable_key,secret_ciphertext,webhook_ciphertext,updated_by) VALUES ('stripe',?,?,?,?,?,?) ON DUPLICATE KEY UPDATE enabled=VALUES(enabled),mode=VALUES(mode),publishable_key=VALUES(publishable_key),secret_ciphertext=COALESCE(VALUES(secret_ciphertext),secret_ciphertext),webhook_ciphertext=COALESCE(VALUES(webhook_ciphertext),webhook_ciphertext),updated_by=VALUES(updated_by)`,
    [
      data.enabled ? 1 : 0,
      data.mode,
      data.publishableKey,
      data.secretKey ? encryptSecret(data.secretKey) : null,
      data.webhookSecret ? encryptSecret(data.webhookSecret) : null,
      req.auth.userId,
    ],
  );
  await audit(req, "super_admin.stripe_updated", "gateway", "stripe", {
    enabled: data.enabled,
    mode: data.mode,
  });
  await notifySuperAdmins(
    "payment",
    "Stripe gateway updated",
    `Stripe ${data.mode} configuration was ${data.enabled ? "enabled" : "disabled"}.`,
    "Payment gateway",
  );
  return gateway();
}
export async function bankAccounts() {
  const [items] = await db.query<RowDataPacket[]>("SELECT id,bank_name bankName,account_name accountName,account_number accountNumber,iban,swift_code swiftCode,instructions,active,created_at createdAt FROM platform_bank_accounts ORDER BY active DESC,id DESC");
  return { items: items.map((item) => ({ ...item, active:Boolean(item.active) })) };
}
export async function saveBankAccount(data: any, req: FastifyRequest) {
  if (!data.bankName || !data.accountName || (!data.iban && !data.accountNumber)) throw Object.assign(new Error("Bank name, account name, and IBAN or account number are required."), { statusCode:400 });
  const [result] = await db.execute<ResultSetHeader>("INSERT INTO platform_bank_accounts (bank_name,account_name,account_number,iban,swift_code,instructions,active,created_by) VALUES (?,?,?,?,?,?,?,?)", [data.bankName,data.accountName,data.accountNumber||null,data.iban||null,data.swiftCode||null,data.instructions||null,data.active===false?0:1,req.auth.userId]);
  return { id:result.insertId };
}
export async function updateBankAccount(id:number, data:any) {
  await db.execute("UPDATE platform_bank_accounts SET active=? WHERE id=?", [data.active?1:0,id]);
  return { id, active:Boolean(data.active) };
}
export async function bankTransfers() {
  const [items] = await db.query<RowDataPacket[]>(`SELECT t.id,t.amount,t.currency,t.receipt_name receiptName,t.receipt_mime receiptMime,t.receipt_data receiptData,t.status,t.review_note reviewNote,t.created_at createdAt,u.full_name customer,b.bank_name bankName,b.account_name accountName FROM wallet_bank_transfers t JOIN users u ON u.id=t.customer_user_id JOIN platform_bank_accounts b ON b.id=t.bank_account_id ORDER BY FIELD(t.status,'pending','approved','declined'),t.id DESC`);
  return { items };
}
export async function reviewBankTransfer(id:number, status:"approved"|"declined", note:string|undefined, req:FastifyRequest) {
  const [result] = await db.execute<ResultSetHeader>("UPDATE wallet_bank_transfers SET status=?,review_note=?,reviewed_by=?,reviewed_at=UTC_TIMESTAMP(6) WHERE id=? AND status='pending'", [status,note||null,req.auth.userId,id]);
  if (!result.affectedRows) throw Object.assign(new Error("Transfer was already reviewed or not found."), { statusCode:409 });
  if (status === "approved") await db.execute(`INSERT INTO platform_transactions (organization_id,customer_user_id,direction,payment_method,amount,currency,status,reference,description) SELECT organization_id,customer_user_id,'income','gateway',amount,currency,'completed',CONCAT('BTR-',id),'Wallet top up via bank transfer' FROM wallet_bank_transfers WHERE id=?`, [id]);
  const [rows] = await db.query<RowDataPacket[]>("SELECT customer_user_id userId,amount FROM wallet_bank_transfers WHERE id=?",[id]);
  if(rows[0]) await createNotifications([Number(rows[0].userId)],"payment",`Bank transfer ${status}`,status==='approved'?`AED ${Number(rows[0].amount).toFixed(2)} was added to your wallet.`:"Your bank transfer receipt was declined.","Wallet");
  return { id,status };
}
export async function backups() {
  const [rows] = await db.query<RowDataPacket[]>(
    "SELECT b.id,b.status,b.backup_type type,b.format,b.filename,b.size_bytes sizeBytes,b.checksum,b.error_message errorMessage,b.created_at createdAt,b.completed_at completedAt,u.full_name createdBy FROM system_backups b JOIN users u ON u.id=b.created_by ORDER BY b.id DESC LIMIT 50",
  );
  return { items: rows };
}
const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const backupDirectory = path.join(projectRoot, "backups");

function backupPayloadPath(id: number) {
  return path.join(backupDirectory, `${id}.backup.enc`);
}

async function databaseSnapshot() {
  const [tables] = await db.query<RowDataPacket[]>(
    "SELECT table_name tableName FROM information_schema.tables WHERE table_schema=DATABASE() AND table_type='BASE TABLE' AND table_name NOT IN ('system_backups','schema_migrations') ORDER BY table_name",
  );
  const data: Record<string, unknown> = {};
  for (const { tableName } of tables) {
    const [rows] = await db.query(`SELECT * FROM \`${String(tableName).replaceAll("`", "``")}\``);
    data[tableName] = rows;
  }
  return JSON.stringify({ version: 2, type: "database", createdAt: new Date().toISOString(), data });
}
async function codeSnapshot() {
  const output = new PassThrough();
  const chunks: Buffer[] = [];
  output.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
  const completed = new Promise<Buffer>((resolve, reject) => {
    output.on("end", () => resolve(Buffer.concat(chunks)));
    output.on("error", reject);
  });
  const archive = new ZipArchive({ zlib: { level: 9 } });
  archive.on("warning", (error: Error) => { if ((error as NodeJS.ErrnoException).code !== "ENOENT") output.destroy(error); });
  archive.on("error", (error: Error) => output.destroy(error));
  archive.pipe(output);
  archive.glob("**/*", {
    cwd: projectRoot,
    dot: true,
    ignore: ["**/node_modules/**", "**/dist/**", "**/.git/**", "**/.env", "**/.env.*", "**/backups/**", "backend/storage/**", "backend/upload/**", "**/*.log"],
  });
  await archive.finalize();
  return completed;
}
async function createBackupOfType(type: "database" | "code", req: FastifyRequest) {
  const [result] = await db.execute<ResultSetHeader>(
    "INSERT INTO system_backups (created_by,status,backup_type,format) VALUES (?,'creating',?,?)",
    [req.auth.userId, type, type === "code" ? "zip" : "json"],
  );
  try {
    const raw = type === "code" ? await codeSnapshot() : Buffer.from(await databaseSnapshot());
    const plaintext = raw.toString("base64");
    const checksum = crypto
      .createHash("sha256")
      .update(raw)
      .digest("hex");
    const encrypted = Buffer.from(encryptSecret(plaintext));
    const filename = `phynxa-${type}-${new Date().toISOString().replace(/[:.]/g, "-")}.${type === "code" ? "zip" : "json"}`;
    await mkdir(backupDirectory, { recursive: true });
    await writeFile(backupPayloadPath(result.insertId), encrypted, { flag: "wx" });
    await db.execute(
      "UPDATE system_backups SET status='ready',filename=?,snapshot=NULL,size_bytes=?,checksum=?,completed_at=UTC_TIMESTAMP(6) WHERE id=?",
      [filename, raw.length, checksum, result.insertId],
    );
    await audit(req, "super_admin.backup_created", "backup", result.insertId, {
      sizeBytes: encrypted.length,
      checksum,
    });
    await notifySuperAdmins(
      "backup",
      "System backup ready",
      `Backup #${result.insertId} completed successfully.`,
      "Backups",
    );
    return { id: result.insertId, type, filename, status: "ready" };
  } catch (e) {
    await db.execute(
      "UPDATE system_backups SET status='failed',error_message=?,completed_at=UTC_TIMESTAMP(6) WHERE id=?",
      [(e as Error).message.slice(0, 500), result.insertId],
    );
    throw e;
  }
}
export async function createBackup(req: FastifyRequest) {
  const database = await createBackupOfType("database", req);
  const code = await createBackupOfType("code", req);
  return { items: [database, code] };
}
export async function downloadBackup(id: number) {
  const [rows] = await db.query<RowDataPacket[]>(
    "SELECT snapshot,checksum,filename,backup_type type,format FROM system_backups WHERE id=? AND status='ready'",
    [id],
  );
  if (!rows[0])
    throw Object.assign(new Error("Backup not found."), { statusCode: 404 });
  let encrypted: string;
  if (rows[0].snapshot) {
    encrypted = Buffer.isBuffer(rows[0].snapshot)
      ? rows[0].snapshot.toString()
      : String(rows[0].snapshot);
  } else {
    try {
      encrypted = (await readFile(backupPayloadPath(id))).toString();
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") {
        throw Object.assign(new Error("Backup file is missing from server storage."), {
          statusCode: 410,
        });
      }
      throw error;
    }
  }
  const decrypted = decryptSecret(encrypted);
  let snapshot = Buffer.from(decrypted, "base64");
  if (crypto.createHash("sha256").update(snapshot).digest("hex") !== rows[0].checksum) {
    // Backups created before v2 stored encrypted UTF-8 JSON rather than base64.
    snapshot = Buffer.from(decrypted, "utf8");
  }
  if (crypto.createHash("sha256").update(snapshot).digest("hex") !== rows[0].checksum)
    throw Object.assign(new Error("Backup integrity check failed."), { statusCode: 409 });
  return {
    snapshot,
    checksum: rows[0].checksum,
    filename: rows[0].filename,
    type: rows[0].type,
    format: rows[0].format,
  };
}
export async function restoreBackup(id: number, confirmation: string, req: FastifyRequest) {
  if (confirmation !== "RESTORE") throw Object.assign(new Error("Type RESTORE to confirm database replacement."), { statusCode: 400 });
  const backup = await downloadBackup(id);
  if (backup.type !== "database") throw Object.assign(new Error("Only database backups can be restored."), { statusCode: 400 });
  const parsed = JSON.parse(backup.snapshot.toString("utf8"));
  if (parsed.version !== 2 || !parsed.data || typeof parsed.data !== "object") throw Object.assign(new Error("Unsupported backup format."), { statusCode: 400 });
  const [current] = await db.query<RowDataPacket[]>("SELECT table_name tableName FROM information_schema.tables WHERE table_schema=DATABASE() AND table_type='BASE TABLE'");
  const allowed = new Set(current.map((row) => String(row.tableName)).filter((name) => !["system_backups", "schema_migrations"].includes(name)));
  const cx = await db.getConnection();
  try {
    await cx.beginTransaction();
    await cx.query("SET FOREIGN_KEY_CHECKS=0");
    for (const table of Object.keys(parsed.data).filter((name) => allowed.has(name))) {
      const escaped = `\`${table.replaceAll("`", "``")}\``;
      await cx.query(`DELETE FROM ${escaped}`);
      for (const row of parsed.data[table]) {
        const column = imageColumns[table];
        if (table === "builder_images") row.bytes = await storeBuilderImage(Buffer.from(row.bytes), false);
        else if (column) row[column] = await storeImage(row[column], imageFolders[table as keyof typeof imageFolders], false);
        if (table === "audit_events" && row.metadata) row.metadata = JSON.stringify(await auditImages(typeof row.metadata === "string" ? JSON.parse(row.metadata) : row.metadata, false, false));
        await cx.query(`INSERT INTO ${escaped} SET ?`, row);
      }
    }
    await cx.query("SET FOREIGN_KEY_CHECKS=1");
    await cx.commit();
  } catch (error) {
    await cx.rollback();
    try { await cx.query("SET FOREIGN_KEY_CHECKS=1"); } catch {}
    throw error;
  } finally { cx.release(); }
  await audit(req, "super_admin.backup_restored", "backup", id, { filename: backup.filename });
  return { restored: true, id, filename: backup.filename };
}
export async function assistantHistory(userId: number) {
  const [rows] = await db.query<RowDataPacket[]>(
    "SELECT id,role,content,created_at createdAt FROM assistant_messages WHERE user_id=? ORDER BY id DESC LIMIT 50",
    [userId],
  );
  return { items: rows.reverse() };
}
export async function assistantReply(userId: number, message: string) {
  await db.execute(
    "INSERT INTO assistant_messages (user_id,role,content) VALUES (?,'user',?)",
    [userId, message],
  );
  const data = await analytics();
  const lower = message.toLowerCase();
  let answer = `Current wallet balance is AED ${data.wallet.balance.toFixed(2)}. Total income is AED ${data.wallet.totalIncome.toFixed(2)}, with AED ${data.wallet.gateway.toFixed(2)} through gateways.`;
  if (lower.includes("request"))
    answer = `There are ${data.requestStatuses.reduce((n: any, r: any) => n + Number(r.count), 0)} requests recorded. ${data.requestStatuses.map((r: any) => `${r.status}: ${r.count}`).join(", ") || "No request data is available yet."}`;
  else if (lower.includes("agent"))
    answer = `There are ${data.agentWorkload.length} agents with recorded workload. ${
      data.agentWorkload
        .slice(0, 3)
        .map((a: any) => `${a.name}: ${a.active} active`)
        .join("; ") || "No assignments are recorded yet."
    }`;
  else if (lower.includes("cash"))
    answer = `Completed cash income is AED ${data.wallet.cash.toFixed(2)}. Wallet income is AED ${data.wallet.walletIncome.toFixed(2)} and gateway income is AED ${data.wallet.gateway.toFixed(2)}.`;
  await db.execute(
    "INSERT INTO assistant_messages (user_id,role,content) VALUES (?,'assistant',?)",
    [userId, answer],
  );
  return { message: answer };
}
