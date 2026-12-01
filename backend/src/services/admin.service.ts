import { storeImage, auditImages } from "../database/images.js";
import type { FastifyRequest } from "fastify";
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { db } from "../database/pool.js";
import { hashPassword } from "../utils/security.js";
import {
  serviceHierarchy,
  saveServiceHierarchy,
} from "./super-admin.service.js";
type Page = { search: string; page: number; limit: number };
async function audit(
  req: FastifyRequest,
  event: string,
  type: string,
  id: number | string,
  metadata: object = {},
) {
  await db.execute(
    "INSERT INTO audit_events (actor_user_id,event_type,entity_type,entity_id,user_agent,metadata) VALUES (?,?,?,?,?,?)",
    [
      req.auth.userId,
      event,
      type,
      String(id),
      req.headers["user-agent"]?.slice(0, 512) ?? null,
      JSON.stringify(await auditImages(metadata)),
    ],
  );
}
export async function overview(org: number) {
  const [[people], [requests], [finance], [days], [agents], [events]] =
    await Promise.all([
      db.query<RowDataPacket[]>(
        `SELECT SUM(role='user') customers,SUM(role='agent') agents,SUM(role='agent' AND status='active') activeAgents FROM users WHERE organization_id=? AND deleted_at IS NULL`,
        [org],
      ),
      db.query<RowDataPacket[]>(
        `SELECT COUNT(*) total,SUM(status IN ('pending','in_progress','review')) active,SUM(status='completed') completed FROM platform_requests WHERE organization_id=?`,
        [org],
      ),
      db.query<RowDataPacket[]>(
        `SELECT COALESCE(SUM(CASE WHEN status='completed' AND direction='income' THEN amount ELSE 0 END),0) income,COALESCE(SUM(CASE WHEN status='completed' AND direction IN ('subtraction','refund') THEN amount ELSE 0 END),0) deductions FROM platform_transactions WHERE organization_id=?`,
        [org],
      ),
      db.query<RowDataPacket[]>(
        `SELECT DATE_FORMAT(created_at,'%Y-%m-%d') date,COUNT(*) count FROM platform_requests WHERE organization_id=? AND created_at>=DATE_SUB(UTC_DATE(),INTERVAL 6 DAY) GROUP BY DATE_FORMAT(created_at,'%Y-%m-%d')`,
        [org],
      ),
      db.query<RowDataPacket[]>(
        `SELECT u.id,u.full_name name,u.status,COUNT(r.id) active FROM users u LEFT JOIN platform_requests r ON r.assigned_agent_id=u.id AND r.status IN ('pending','in_progress','review') WHERE u.organization_id=? AND u.role='agent' AND u.deleted_at IS NULL GROUP BY u.id ORDER BY active DESC LIMIT 6`,
        [org],
      ),
      db.query<RowDataPacket[]>(
        `SELECT ae.id,ae.event_type eventType,ae.created_at createdAt,u.full_name actor FROM audit_events ae JOIN users u ON u.id=ae.actor_user_id WHERE u.organization_id=? ORDER BY ae.id DESC LIMIT 7`,
        [org],
      ),
    ]);
  const map = new Map(days.map((x) => [String(x.date), Number(x.count)]));
  const dailyRequests = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setUTCHours(0, 0, 0, 0);
    d.setUTCDate(d.getUTCDate() - (6 - i));
    const date = d.toISOString().slice(0, 10);
    return { date, count: map.get(date) ?? 0 };
  });
  const f: any = finance[0] || {};
  return {
    metrics: {
      customers: Number(people[0]?.customers || 0),
      agents: Number(people[0]?.agents || 0),
      activeAgents: Number(people[0]?.activeAgents || 0),
      activeRequests: Number(requests[0]?.active || 0),
      completedRequests: Number(requests[0]?.completed || 0),
      income: Number(f.income || 0),
      balance: Number(f.income || 0) - Number(f.deductions || 0),
    },
    dailyRequests,
    agents,
    recentEvents: events,
  };
}
export async function users(org: number, role: string, q: Page) {
  const safeRole = role === "agent" || role === "accountant" ? role : "user";
  const off = (q.page - 1) * q.limit,
    s = `%${q.search}%`;
  const [items] = await db.query<RowDataPacket[]>(
    `SELECT u.id,u.full_name fullName,u.email,u.phone_e164 phone,u.role,u.status,p.avatar_data avatarData,u.last_login_at lastLoginAt,u.created_at createdAt,co.assigned_agent_id assignedAgentId,a.full_name assignedAgent FROM users u LEFT JOIN client_ownerships co ON co.client_user_id=u.id AND co.organization_id=? AND co.released_at IS NULL LEFT JOIN users a ON a.id=co.assigned_agent_id LEFT JOIN user_profiles p ON p.user_id=u.id WHERE u.organization_id=? AND u.role=? AND u.deleted_at IS NULL AND (u.full_name LIKE ? OR u.email LIKE ?) ORDER BY u.id DESC LIMIT ? OFFSET ?`,
    [org, org, safeRole, s, s, q.limit, off],
  );
  return { items };
}
export async function createUser(org: number, data: any, req: FastifyRequest) {
  const cx = await db.getConnection();
  try {
    await cx.beginTransaction();
    const [r] = await cx.execute<ResultSetHeader>(
      "INSERT INTO users (organization_id,role,full_name,email,phone_e164,password_hash,email_verified_at,status) VALUES (?,?,?,?,?,?,UTC_TIMESTAMP(6),'active')",
      [
        org,
        data.role,
        data.fullName,
        data.email,
        data.phone || null,
        await hashPassword(data.password),
      ],
    );
    if (data.role === "user")
      await cx.execute(
        "INSERT INTO client_ownerships (client_user_id,organization_id,assigned_by) VALUES (?,?,?)",
        [r.insertId, org, req.auth.userId],
      );
    await cx.commit();
    await audit(req, "admin.user_created", "user", r.insertId, {
      role: data.role,
    });
    return { id: r.insertId };
  } catch (e) {
    await cx.rollback();
    if ((e as any).code === "ER_DUP_ENTRY")
      throw Object.assign(new Error("This email is already registered."), {
        statusCode: 409,
      });
    throw e;
  } finally {
    cx.release();
  }
}
export async function updateUser(
  org: number,
  id: number,
  data: any,
  req: FastifyRequest,
) {
  const [rows] = await db.query<RowDataPacket[]>(
    "SELECT role FROM users WHERE id=? AND organization_id=? AND role IN ('agent','accountant','user') AND deleted_at IS NULL",
    [id, org],
  );
  if (!rows[0])
    throw Object.assign(new Error("User not found in your company."), {
      statusCode: 404,
    });
  if (data.status)
    await db.execute(
      "UPDATE users SET status=?,token_version=token_version+1 WHERE id=? AND organization_id=?",
      [data.status, id, org],
    );
  if (rows[0].role === "user" && data.agentId !== undefined) {
    if (data.agentId) {
      const [a] = await db.query<RowDataPacket[]>(
        "SELECT id FROM users WHERE id=? AND organization_id=? AND role='agent' AND status='active'",
        [data.agentId, org],
      );
      if (!a[0])
        throw Object.assign(
          new Error("Select an active agent from your company."),
          { statusCode: 400 },
        );
    }
    await db.execute(
      "UPDATE client_ownerships SET assigned_agent_id=?,assigned_by=?,assigned_at=UTC_TIMESTAMP(6) WHERE client_user_id=? AND organization_id=? AND released_at IS NULL",
      [data.agentId ?? null, req.auth.userId, id, org],
    );
  }
  await audit(req, "admin.user_updated", "user", id, data);
  return { id };
}
export async function services(org: number) {
  const [items] = await db.query<RowDataPacket[]>(
    `SELECT ps.id serviceId,ps.organization_id organizationId,ps.name,ps.name_ar nameAr,ps.name_fr nameFr,ps.name_ur nameUr,ps.description,ps.image_data imageData,ps.status platformStatus,os.id,os.price,os.currency,COALESCE(os.status,IF(ps.organization_id=?,'active','inactive')) status FROM platform_services ps LEFT JOIN organization_services os ON os.service_id=ps.id AND os.organization_id=? WHERE ps.status='active' AND (ps.organization_id=? OR ps.organization_id IS NULL) ORDER BY ps.name`,
    [org, org, org],
  );
  for (const item of items) {
    const [subServices] = await db.query<RowDataPacket[]>(
      `SELECT ss.id,ss.name,ss.description,ss.image_data imageData,ss.status,COUNT(st.id) stepCount,
       COALESCE(SUM(CASE WHEN st.status='active' THEN st.total_price ELSE 0 END),0) totalPrice,
       COALESCE(MAX(st.currency),'AED') currency
       FROM service_sub_services ss LEFT JOIN sub_service_steps st ON st.sub_service_id=ss.id
       WHERE ss.service_id=? GROUP BY ss.id,ss.name,ss.description,ss.image_data,ss.status,ss.sort_order ORDER BY ss.sort_order,ss.id`,
      [item.serviceId],
    );
    item.subServices = subServices;
  }
  return { items };
}
export async function saveService(org: number, d: any, req: FastifyRequest) {
  const [allowed] = await db.query<RowDataPacket[]>(
    "SELECT id FROM platform_services WHERE id=? AND status='active' AND (organization_id=? OR organization_id IS NULL)",
    [d.serviceId, org],
  );
  if (!allowed[0])
    throw Object.assign(
      new Error("This service does not belong to your company."),
      { statusCode: 403 },
    );
  await db.execute(
    `INSERT INTO organization_services (organization_id,service_id,price,currency,status) VALUES (?,?,?,?,?) ON DUPLICATE KEY UPDATE price=VALUES(price),currency=VALUES(currency),status=VALUES(status)`,
    [org, d.serviceId, d.price, d.currency, d.status],
  );
  await audit(req, "admin.service_updated", "service", d.serviceId, d);
  return { serviceId: d.serviceId };
}
export async function createOwnService(
  org: number,
  d: any,
  req: FastifyRequest,
) {
  try {
    const [r] = await db.execute<ResultSetHeader>(
      "INSERT INTO platform_services(organization_id,name,name_ar,name_fr,name_ur,description,image_data,status,created_by) VALUES (?,?,?,?,?,?,?,?,?)",
      [
        org,
        d.name,
        d.nameAr || null,
        d.nameFr || null,
        d.nameUr || null,
        d.description || null,
        await storeImage(d.imageData, "catalog"),
        d.status,
        req.auth.userId,
      ],
    );
    await db.execute(
      "INSERT INTO organization_services(organization_id,service_id,status) VALUES (?,?,'active')",
      [org, r.insertId],
    );
    await audit(req, "admin.service_created", "service", r.insertId);
    return { id: r.insertId };
  } catch (e) {
    if ((e as any).code === "ER_DUP_ENTRY")
      throw Object.assign(
        new Error("Your company already has a service with this name."),
        { statusCode: 409 },
      );
    throw e;
  }
}
export async function updateOwnService(
  org: number,
  id: number,
  d: any,
  req: FastifyRequest,
) {
  const map: any = {
      name: "name",
      nameAr: "name_ar",
      nameFr: "name_fr",
      nameUr: "name_ur",
      description: "description",
      imageData: "image_data",
      status: "status",
    },
    sets: string[] = [],
    values: any[] = [];
  for (const [k, v] of Object.entries(d)) {
    sets.push(`${map[k]}=?`);
    values.push(k === "imageData" ? await storeImage(v as string, "catalog") : v || null);
  }
  const [r] = await db.execute<ResultSetHeader>(
    `UPDATE platform_services SET ${sets.join(",")} WHERE id=? AND organization_id=?`,
    [...values, id, org],
  );
  if (!r.affectedRows)
    throw Object.assign(
      new Error("Only services owned by your company can be edited."),
      { statusCode: 403 },
    );
  await audit(req, "admin.service_updated", "service", id, d);
  return { id };
}
export async function deleteOwnService(
  org: number,
  id: number,
  req: FastifyRequest,
) {
  const [rows] = await db.query<RowDataPacket[]>(
    "SELECT name FROM platform_services WHERE id=? AND organization_id=?",
    [id, org],
  );
  if (!rows[0])
    throw Object.assign(
      new Error("Only services owned by your company can be deleted."),
      { statusCode: 403 },
    );
  await audit(req, "admin.service_deleted", "service", id, {
    name: rows[0].name,
  });
  await db.execute(
    "DELETE FROM platform_services WHERE id=? AND organization_id=?",
    [id, org],
  );
}
async function assertOwnService(org: number, id: number) {
  const [rows] = await db.query<RowDataPacket[]>(
    "SELECT id FROM platform_services WHERE id=? AND organization_id=?",
    [id, org],
  );
  if (!rows[0])
    throw Object.assign(
      new Error("Only services owned by your company can be edited."),
      { statusCode: 403 },
    );
}
export async function ownServiceHierarchy(org: number, id: number) {
  await assertOwnService(org, id);
  return serviceHierarchy(id);
}
export async function saveOwnServiceHierarchy(
  org: number,
  id: number,
  d: any,
  req: FastifyRequest,
) {
  await assertOwnService(org, id);
  return saveServiceHierarchy(id, d, req);
}
export async function catalog(org: number) {
  const [services] = await db.query<RowDataPacket[]>(
    `SELECT ps.id,ps.name,ps.description,ps.image_data imageData FROM platform_services ps LEFT JOIN organization_services os ON os.service_id=ps.id AND os.organization_id=? WHERE ps.status='active' AND (ps.organization_id=? OR (ps.organization_id IS NULL AND os.status='active')) ORDER BY ps.name`,
    [org, org],
  );
  for (const service of services) {
    const [subs] = await db.query<RowDataPacket[]>(
      "SELECT id,name,description,image_data imageData FROM service_sub_services WHERE service_id=? AND status='active' ORDER BY sort_order,id",
      [service.id],
    );
    for (const sub of subs) {
      const [steps] = await db.query<RowDataPacket[]>(
        "SELECT id,name,description,government_fee governmentFee,company_fee companyFee,vat,total_price totalPrice,currency,sort_order sortOrder FROM sub_service_steps WHERE sub_service_id=? AND status='active' ORDER BY sort_order,id",
        [sub.id],
      );
      sub.steps = steps;
      const [requestFields] = await db.query<RowDataPacket[]>(
        `SELECT rf.id,rf.label,rf.field_type fieldType,rf.placeholder,rf.options_json options,rf.document_type_id documentTypeId,
         rf.sort_order sortOrder,dt.name documentType,dt.requires_expiry requiresExpiry,dt.accepted_mime_types acceptedMimeTypes
         FROM sub_service_request_fields rf LEFT JOIN document_types dt ON dt.id=rf.document_type_id
         WHERE rf.sub_service_id=? AND rf.active=TRUE ORDER BY rf.sort_order,rf.id`,
        [sub.id],
      );
      sub.requestFields = requestFields.map((field) => ({
        ...field,
        options: Array.isArray(field.options) ? field.options : JSON.parse(String(field.options || "[]")),
      }));
    }
    service.subServices = subs;
  }
  return { items: services };
}
export async function agentServiceAllocations(org: number, agentId: number) {
  const [agent] = await db.query<RowDataPacket[]>(
    "SELECT id FROM users WHERE id=? AND organization_id=? AND role='agent' AND deleted_at IS NULL",
    [agentId, org],
  );
  if (!agent[0])
    throw Object.assign(new Error("Agent not found in your company."), {
      statusCode: 404,
    });
  const available = (await catalog(org)).items;
  const [selected] = await db.query<RowDataPacket[]>(
    "SELECT sub_service_id subServiceId FROM agent_service_allocations WHERE organization_id=? AND agent_user_id=? AND active=TRUE",
    [org, agentId],
  );
  return {
    available,
    subServiceIds: selected.map((row) => Number(row.subServiceId)),
  };
}

export async function saveAgentServiceAllocations(
  org: number,
  agentId: number,
  subServiceIds: number[],
  req: FastifyRequest,
) {
  const unique = [...new Set(subServiceIds)];
  const cx = await db.getConnection();
  try {
    await cx.beginTransaction();
    const [agent] = await cx.query<RowDataPacket[]>(
      "SELECT id FROM users WHERE id=? AND organization_id=? AND role='agent' AND status='active' AND deleted_at IS NULL FOR UPDATE",
      [agentId, org],
    );
    if (!agent[0])
      throw Object.assign(
        new Error("Select an active agent from your company."),
        {
          statusCode: 400,
        },
      );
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
        throw Object.assign(
          new Error(
            "One or more selected services are not available to this company.",
          ),
          { statusCode: 400 },
        );
    }
    await cx.execute(
      "DELETE FROM agent_service_allocations WHERE organization_id=? AND agent_user_id=?",
      [org, agentId],
    );
    for (const row of allowed)
      await cx.execute(
        "INSERT INTO agent_service_allocations(organization_id,agent_user_id,service_id,sub_service_id,assigned_by) VALUES (?,?,?,?,?)",
        [org, agentId, row.serviceId, row.id, req.auth.userId],
      );
    await cx.commit();
    await audit(req, "admin.agent_services_updated", "user", agentId, {
      subServiceIds: unique,
    });
    return { agentId, subServiceIds: unique };
  } catch (error) {
    await cx.rollback();
    throw error;
  } finally {
    cx.release();
  }
}

async function eligibleAgent(
  cx: any,
  org: number,
  agentId: number,
  subServiceId: number,
) {
  const [rows] = await cx.query(
    `SELECT u.id FROM users u JOIN agent_service_allocations asa
       ON asa.agent_user_id=u.id AND asa.organization_id=u.organization_id
     WHERE u.id=? AND u.organization_id=? AND u.role='agent' AND u.status='active'
       AND u.deleted_at IS NULL AND asa.sub_service_id=? AND asa.active=TRUE`,
    [agentId, org, subServiceId],
  );
  return Boolean(rows[0]);
}

async function assignAgentByRules(
  cx: any,
  org: number,
  customerId: number,
  subServiceId: number,
  requestedAgentId?: number | null,
) {
  if (requestedAgentId) {
    if (!(await eligibleAgent(cx, org, requestedAgentId, subServiceId)))
      throw Object.assign(
        new Error("The selected agent is not allocated to this service."),
        { statusCode: 400 },
      );
    return requestedAgentId;
  }
  const [owner] = await cx.query(
    `SELECT assigned_agent_id agentId FROM client_ownerships
     WHERE client_user_id=? AND organization_id=? AND released_at IS NULL LIMIT 1`,
    [customerId, org],
  );
  if (
    owner[0]?.agentId &&
    (await eligibleAgent(cx, org, Number(owner[0].agentId), subServiceId))
  )
    return Number(owner[0].agentId);
  const [agents] = await cx.query(
    `SELECT u.id,COUNT(r.id) workload FROM users u
     JOIN agent_service_allocations asa ON asa.agent_user_id=u.id
       AND asa.organization_id=? AND asa.sub_service_id=? AND asa.active=TRUE
     LEFT JOIN platform_requests r ON r.assigned_agent_id=u.id
       AND r.status IN ('pending','in_progress','review')
     WHERE u.organization_id=? AND u.role='agent' AND u.status='active' AND u.deleted_at IS NULL
     GROUP BY u.id ORDER BY workload ASC,u.id ASC LIMIT 1 FOR UPDATE`,
    [org, subServiceId, org],
  );
  return agents[0] ? Number(agents[0].id) : null;
}
export async function requests(org: number, q: Page) {
  const s = `%${q.search}%`,
    off = (q.page - 1) * q.limit;
  const [items] = await db.query<RowDataPacket[]>(
    `SELECT r.id,r.status,r.created_at createdAt,r.updated_at updatedAt,c.full_name customer,c.email,a.full_name agent,r.assigned_agent_id agentId,ps.name service FROM platform_requests r JOIN users c ON c.id=r.customer_user_id LEFT JOIN users a ON a.id=r.assigned_agent_id LEFT JOIN platform_services ps ON ps.id=r.service_id WHERE r.organization_id=? AND (c.full_name LIKE ? OR ps.name LIKE ? OR CAST(r.id AS CHAR) LIKE ?) ORDER BY r.id DESC LIMIT ? OFFSET ?`,
    [org, s, s, s, q.limit, off],
  );
  return { items };
}
export async function createRequest(org: number, d: any, req: FastifyRequest) {
  const cx = await db.getConnection();
  try {
    await cx.beginTransaction();
    const [customer] = await cx.query<RowDataPacket[]>(
      "SELECT id FROM users WHERE id=? AND organization_id=? AND role='user' AND status='active'",
      [d.customerUserId, org],
    );
    if (!customer[0])
      throw Object.assign(new Error("Customer not found in your company."), {
        statusCode: 400,
      });
    const [sub] = await cx.query<RowDataPacket[]>(
      "SELECT ss.id,ss.service_id FROM service_sub_services ss JOIN organization_services os ON os.service_id=ss.service_id AND os.organization_id=? AND os.status='active' WHERE ss.id=? AND ss.service_id=? AND ss.status='active'",
      [org, d.subServiceId, d.serviceId],
    );
    if (!sub[0])
      throw Object.assign(
        new Error("This service is not available to your company."),
        { statusCode: 400 },
      );
    const assignedAgentId = await assignAgentByRules(
      cx,
      org,
      d.customerUserId,
      d.subServiceId,
      d.agentId,
    );
    if (!assignedAgentId)
      throw Object.assign(
        new Error("No active agent is allocated to this service yet."),
        { statusCode: 409 },
      );
    const [steps] = await cx.query<RowDataPacket[]>(
      "SELECT id,name,government_fee,company_fee,vat,total_price,currency,sort_order FROM sub_service_steps WHERE sub_service_id=? AND status='active' ORDER BY sort_order,id",
      [d.subServiceId],
    );
    const total = steps.reduce((n, x) => n + Number(x.total_price), 0),
      currency = String(steps[0]?.currency || "AED");
    const [r] = await cx.execute<ResultSetHeader>(
      "INSERT INTO platform_requests(organization_id,customer_user_id,beneficiary_member_id,assigned_agent_id,service_id,sub_service_id,current_step_id,quoted_total,currency,status) VALUES (?,?,?,?,?,?,?,?,?,'pending')",
      [
        org,
        d.customerUserId,
        d.memberId || null,
        assignedAgentId,
        d.serviceId,
        d.subServiceId,
        steps[0]?.id || null,
        total,
        currency,
      ],
    );
    for (const step of steps)
      await cx.execute(
        "INSERT INTO request_steps(request_id,source_step_id,name,government_fee,company_fee,vat,total_price,currency,sort_order) VALUES (?,?,?,?,?,?,?,?,?)",
        [
          r.insertId,
          step.id,
          step.name,
          step.government_fee,
          step.company_fee,
          step.vat,
          step.total_price,
          step.currency,
          step.sort_order,
        ],
      );
    for (const fieldValue of d.fieldValues || []) {
      const [fieldRows] = await cx.query<RowDataPacket[]>(
        "SELECT id,field_type FROM sub_service_request_fields WHERE id=? AND sub_service_id=? AND active=TRUE",
        [fieldValue.fieldId, d.subServiceId],
      );
      if (!fieldRows[0])
        throw Object.assign(new Error("A request field is not valid for this sub-service."), { statusCode: 400 });
      if (fieldValue.documentId) {
        const [documentRows] = await cx.query<RowDataPacket[]>(
          "SELECT id FROM request_documents WHERE id=? AND customer_user_id=? AND organization_id=?",
          [fieldValue.documentId, d.customerUserId, org],
        );
        if (!documentRows[0])
          throw Object.assign(new Error("The selected document does not belong to this customer."), { statusCode: 400 });
      }
      await cx.execute(
        "INSERT INTO request_field_values(request_id,field_id,value_text,document_id) VALUES (?,?,?,?)",
        [r.insertId, fieldValue.fieldId, fieldValue.value || null, fieldValue.documentId || null],
      );
    }
    await cx.execute(
      "UPDATE client_ownerships SET assigned_agent_id=?,assigned_by=?,assigned_at=UTC_TIMESTAMP(6) WHERE client_user_id=? AND organization_id=? AND released_at IS NULL",
      [assignedAgentId, req.auth.userId, d.customerUserId, org],
    );
    await cx.commit();
    await audit(req, "admin.request_created", "request", r.insertId, {
      customerUserId: d.customerUserId,
      subServiceId: d.subServiceId,
      total,
    });
    return { id: r.insertId, assignedAgentId };
  } catch (e) {
    await cx.rollback();
    throw e;
  } finally {
    cx.release();
  }
}
export async function updateRequest(
  org: number,
  id: number,
  d: any,
  req: FastifyRequest,
) {
  if (d.agentId) {
    const [a] = await db.query<RowDataPacket[]>(
      `SELECT r.id FROM platform_requests r JOIN agent_service_allocations asa
       ON asa.sub_service_id=r.sub_service_id AND asa.organization_id=r.organization_id
       JOIN users u ON u.id=asa.agent_user_id
       WHERE r.id=? AND r.organization_id=? AND asa.agent_user_id=? AND asa.active=TRUE
         AND u.organization_id=? AND u.role='agent' AND u.status='active' AND u.deleted_at IS NULL`,
      [id, org, d.agentId, org],
    );
    if (!a[0])
      throw Object.assign(
        new Error(
          "The selected agent is not allocated to this request service.",
        ),
        { statusCode: 400 },
      );
  }
  const sets = [],
    vals: any[] = [];
  if (d.status) {
    sets.push("status=?");
    vals.push(d.status);
  }
  if (d.agentId !== undefined) {
    sets.push("assigned_agent_id=?");
    vals.push(d.agentId);
  }
  const [r] = await db.execute<ResultSetHeader>(
    `UPDATE platform_requests SET ${sets.join(",")} WHERE id=? AND organization_id=?`,
    [...vals, id, org],
  );
  if (!r.affectedRows)
    throw Object.assign(new Error("Request not found."), { statusCode: 404 });
  await audit(req, "admin.request_updated", "request", id, d);
  return { id };
}
export async function documents(org: number, q: Page) {
  const s = `%${q.search}%`,
    off = (q.page - 1) * q.limit;
  const [items] = await db.query<RowDataPacket[]>(
    `SELECT d.id,d.name,d.status,d.expires_at expiresAt,d.created_at createdAt,u.full_name customer,d.request_id requestId FROM request_documents d JOIN users u ON u.id=d.customer_user_id WHERE d.organization_id=? AND (d.name LIKE ? OR u.full_name LIKE ?) ORDER BY d.id DESC LIMIT ? OFFSET ?`,
    [org, s, s, q.limit, off],
  );
  return { items };
}

export async function documentTypes(org: number) {
  const [items] = await db.query<RowDataPacket[]>(
    `SELECT id,name,description,requires_expiry requiresExpiry,accepted_mime_types acceptedMimeTypes,active,organization_id organizationId
     FROM document_types WHERE organization_id=? OR organization_id IS NULL ORDER BY organization_id IS NULL,name`,
    [org],
  );
  return { items: items.map((item) => ({ ...item, acceptedMimeTypes: String(item.acceptedMimeTypes).split(",") })) };
}

export async function createDocumentType(org: number, data: any, req: FastifyRequest) {
  const [result] = await db.execute<ResultSetHeader>(
    `INSERT INTO document_types(organization_id,name,description,requires_expiry,accepted_mime_types,active,created_by) VALUES (?,?,?,?,?,?,?)`,
    [org, data.name, data.description || null, data.requiresExpiry, data.acceptedMimeTypes.join(","), data.active, req.auth.userId],
  );
  await audit(req, "admin.document_type_created", "document_type", result.insertId, { name: data.name });
  return { id: result.insertId };
}

export async function updateDocumentType(org: number, id: number, data: any, req: FastifyRequest) {
  const fields: string[] = [], values: any[] = [];
  const map: Record<string,string> = { name:"name", description:"description", requiresExpiry:"requires_expiry", active:"active" };
  for (const [key, column] of Object.entries(map)) if (data[key] !== undefined) { fields.push(`${column}=?`); values.push(data[key] === "" ? null : data[key]); }
  if (data.acceptedMimeTypes) { fields.push("accepted_mime_types=?"); values.push(data.acceptedMimeTypes.join(",")); }
  values.push(id, org);
  const [result] = await db.execute<ResultSetHeader>(`UPDATE document_types SET ${fields.join(",")} WHERE id=? AND organization_id=?`, values);
  if (!result.affectedRows) throw Object.assign(new Error("Document type not found or is managed globally."), { statusCode: 404 });
  await audit(req, "admin.document_type_updated", "document_type", id, data);
  return { id };
}
export async function transactions(org: number, q: Page) {
  const s = `%${q.search}%`,
    off = (q.page - 1) * q.limit;
  const [items] = await db.query<RowDataPacket[]>(
    `SELECT t.id,t.direction,t.payment_method paymentMethod,t.amount,t.currency,t.status,t.reference,t.description,t.created_at createdAt,u.full_name customer FROM platform_transactions t LEFT JOIN users u ON u.id=t.customer_user_id WHERE t.organization_id=? AND (t.reference LIKE ? OR t.description LIKE ? OR u.full_name LIKE ?) ORDER BY t.id DESC LIMIT ? OFFSET ?`,
    [org, s, s, s, q.limit, off],
  );
  return { items };
}
export async function createTransaction(
  org: number,
  d: any,
  req: FastifyRequest,
) {
  if (d.customerUserId) {
    const [u] = await db.query<RowDataPacket[]>(
      "SELECT id FROM users WHERE id=? AND organization_id=? AND role='user'",
      [d.customerUserId, org],
    );
    if (!u[0])
      throw Object.assign(new Error("Customer not found in your company."), {
        statusCode: 400,
      });
  }
  const [r] = await db.execute<ResultSetHeader>(
    `INSERT INTO platform_transactions (organization_id,customer_user_id,direction,payment_method,amount,currency,status,reference,description) VALUES (?,?,?,?,?,?,'completed',?,?)`,
    [
      org,
      d.customerUserId ?? null,
      d.direction,
      d.paymentMethod,
      d.amount,
      d.currency,
      d.reference || null,
      d.description || null,
    ],
  );
  await audit(req, "admin.transaction_recorded", "transaction", r.insertId, d);
  return { id: r.insertId };
}
export async function settings(org: number) {
  const [rows] = await db.query<RowDataPacket[]>(
    `SELECT o.name,o.slug,o.status,p.email,p.phone_e164 phone,p.country_code countryCode,p.address FROM organizations o LEFT JOIN organization_profiles p ON p.organization_id=o.id WHERE o.id=?`,
    [org],
  );
  return rows[0];
}
export async function saveSettings(org: number, d: any, req: FastifyRequest) {
  const name = String(d.name || "").trim();
  if (name.length < 2)
    throw Object.assign(new Error("Company name is required."), {
      statusCode: 400,
    });
  await db.execute("UPDATE organizations SET name=? WHERE id=?", [name, org]);
  await db.execute(
    `INSERT INTO organization_profiles (organization_id,email,phone_e164,country_code,address) VALUES (?,?,?,?,?) ON DUPLICATE KEY UPDATE email=VALUES(email),phone_e164=VALUES(phone_e164),country_code=VALUES(country_code),address=VALUES(address)`,
    [
      org,
      d.email || null,
      d.phone || null,
      d.countryCode || null,
      d.address || null,
    ],
  );
  await audit(req, "admin.settings_updated", "organization", org);
  return settings(org);
}
