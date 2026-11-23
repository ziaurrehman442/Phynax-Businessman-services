import type { FastifyRequest } from "fastify";
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { db } from "../database/pool.js";
type Auth = FastifyRequest["auth"];
const deny = () =>
  Object.assign(new Error("This request is not assigned to you."), {
    statusCode: 403,
  });
async function audit(auth: Auth, event: string, id: number, data: object = {}) {
  await db.execute(
    "INSERT INTO audit_events(actor_user_id,event_type,entity_type,entity_id,metadata) VALUES (?,?,?,?,?)",
    [auth.userId, event, "request", String(id), JSON.stringify(data)],
  );
}
export async function overview(auth: Auth) {
  const [[clients], [requests], [days], [recent]] = await Promise.all([
    db.query<RowDataPacket[]>(
      "SELECT COUNT(*) total FROM client_ownerships WHERE assigned_agent_id=? AND released_at IS NULL",
      [auth.userId],
    ),
    db.query<RowDataPacket[]>(
      `SELECT COUNT(*) total,SUM(status IN ('pending','in_progress','review')) active,SUM(status='completed' AND updated_at>=DATE_FORMAT(UTC_DATE(),'%Y-%m-01')) completed FROM platform_requests WHERE assigned_agent_id=?`,
      [auth.userId],
    ),
    db.query<RowDataPacket[]>(
      `SELECT DATE_FORMAT(created_at,'%Y-%m-%d') date,COUNT(*) count FROM platform_requests WHERE assigned_agent_id=? AND created_at>=DATE_SUB(UTC_DATE(),INTERVAL 6 DAY) GROUP BY DATE_FORMAT(created_at,'%Y-%m-%d')`,
      [auth.userId],
    ),
    db.query<RowDataPacket[]>(
      `SELECT r.id,r.status,r.updated_at updatedAt,u.full_name customer,ps.name service,ss.name subService,
       p.avatar_data avatarData,COALESCE(m.full_name,u.full_name) beneficiaryName,
       m.relationship_role beneficiaryRelationship,r.beneficiary_member_id beneficiaryMemberId
       FROM platform_requests r JOIN users u ON u.id=r.customer_user_id
       LEFT JOIN customer_family_members m ON m.id=r.beneficiary_member_id AND m.customer_user_id=r.customer_user_id
       LEFT JOIN user_profiles p ON p.user_id=u.id LEFT JOIN platform_services ps ON ps.id=r.service_id
       LEFT JOIN service_sub_services ss ON ss.id=r.sub_service_id
       WHERE r.assigned_agent_id=? AND r.status='pending'
       ORDER BY r.updated_at DESC LIMIT 5`,
      [auth.userId],
    ),
  ]);
  const map = new Map(days.map((x) => [String(x.date), Number(x.count)]));
  return {
    metrics: {
      clients: Number(clients[0]?.total || 0),
      active: Number(requests[0]?.active || 0),
      completed: Number(requests[0]?.completed || 0),
      total: Number(requests[0]?.total || 0),
    },
    dailyRequests: Array.from({ length: 7 }, (_, i) => {
      const d = new Date();
      d.setUTCHours(0, 0, 0, 0);
      d.setUTCDate(d.getUTCDate() - (6 - i));
      const date = d.toISOString().slice(0, 10);
      return { date, count: map.get(date) || 0 };
    }),
    recent,
  };
}
export async function clients(auth: Auth, search: string, page = 1) {
  const s = `%${search}%`;
  const limit = 10;
  const offset = (page - 1) * limit;
  const [itemsResult, countResult, summaryResult] = await Promise.all([
    db.query<RowDataPacket[]>(
      `SELECT u.id,u.full_name fullName,u.email,u.phone_e164 phone,u.status,p.avatar_data avatarData,
       COUNT(r.id) requests,SUM(r.status IN ('pending','in_progress','review')) activeRequests
       FROM client_ownerships co JOIN users u ON u.id=co.client_user_id
       LEFT JOIN user_profiles p ON p.user_id=u.id
       LEFT JOIN platform_requests r ON r.customer_user_id=u.id AND r.assigned_agent_id=?
       WHERE co.assigned_agent_id=? AND co.released_at IS NULL
       AND (u.full_name LIKE ? OR u.email LIKE ? OR COALESCE(u.phone_e164,'') LIKE ?)
       GROUP BY u.id ORDER BY u.full_name LIMIT ? OFFSET ?`,
      [auth.userId, auth.userId, s, s, s, limit, offset],
    ),
    db.query<RowDataPacket[]>(
      `SELECT COUNT(*) total FROM client_ownerships co JOIN users u ON u.id=co.client_user_id
       WHERE co.assigned_agent_id=? AND co.released_at IS NULL
       AND (u.full_name LIKE ? OR u.email LIKE ? OR COALESCE(u.phone_e164,'') LIKE ?)`,
      [auth.userId, s, s, s],
    ),
    db.query<RowDataPacket[]>(
      `SELECT COUNT(DISTINCT co.client_user_id) clients,
       COUNT(DISTINCT CASE WHEN r.status IN ('pending','in_progress','review') THEN r.id END) activeApplications
       FROM client_ownerships co LEFT JOIN platform_requests r
       ON r.customer_user_id=co.client_user_id AND r.assigned_agent_id=co.assigned_agent_id
       WHERE co.assigned_agent_id=? AND co.released_at IS NULL`,
      [auth.userId],
    ),
  ]);
  const total = Number(countResult[0][0]?.total || 0);
  return {
    items: itemsResult[0],
    page,
    limit,
    total,
    pages: Math.max(1, Math.ceil(total / limit)),
    summary: {
      clients: Number(summaryResult[0][0]?.clients || 0),
      activeApplications: Number(summaryResult[0][0]?.activeApplications || 0),
    },
  };
}
export async function requests(auth: Auth, search: string, page = 1) {
  const s = `%${search}%`;
  const limit = 10, offset = (page - 1) * limit;
  const [itemsResult, countResult] = await Promise.all([
  db.query<RowDataPacket[]>(
    `SELECT r.id,r.status,r.quoted_total quotedTotal,r.currency,r.created_at createdAt,r.updated_at updatedAt,
     u.full_name customer,p.avatar_data avatarData,ps.name service,ss.name subService,
     COALESCE(m.full_name,u.full_name) beneficiaryName,m.relationship_role beneficiaryRelationship,
     m.phone_e164 beneficiaryPhone,m.email beneficiaryEmail,r.beneficiary_member_id beneficiaryMemberId
     FROM platform_requests r JOIN users u ON u.id=r.customer_user_id
     LEFT JOIN customer_family_members m ON m.id=r.beneficiary_member_id AND m.customer_user_id=r.customer_user_id
     LEFT JOIN user_profiles p ON p.user_id=u.id LEFT JOIN platform_services ps ON ps.id=r.service_id
     LEFT JOIN service_sub_services ss ON ss.id=r.sub_service_id
     WHERE r.assigned_agent_id=? AND (u.full_name LIKE ? OR u.email LIKE ? OR COALESCE(u.phone_e164,'') LIKE ? OR m.full_name LIKE ? OR m.email LIKE ? OR m.phone_e164 LIKE ? OR ps.name LIKE ? OR ss.name LIKE ?)
     ORDER BY r.updated_at DESC LIMIT ? OFFSET ?`,
    [auth.userId, s, s, s, s, s, s, s, s, limit, offset],
  ),
  db.query<RowDataPacket[]>(
    `SELECT COUNT(*) total FROM platform_requests r JOIN users u ON u.id=r.customer_user_id
     LEFT JOIN customer_family_members m ON m.id=r.beneficiary_member_id AND m.customer_user_id=r.customer_user_id
     LEFT JOIN platform_services ps ON ps.id=r.service_id LEFT JOIN service_sub_services ss ON ss.id=r.sub_service_id
     WHERE r.assigned_agent_id=? AND (u.full_name LIKE ? OR u.email LIKE ? OR COALESCE(u.phone_e164,'') LIKE ? OR m.full_name LIKE ? OR m.email LIKE ? OR m.phone_e164 LIKE ? OR ps.name LIKE ? OR ss.name LIKE ?)`,
    [auth.userId, s, s, s, s, s, s, s, s],
  )]);
  const total=Number(countResult[0][0]?.total||0);
  return { items:itemsResult[0],page,limit,total,pages:Math.max(1,Math.ceil(total/limit)) };
}
export async function request(auth: Auth, id: number) {
  const [rows] = await db.query<RowDataPacket[]>(
    `SELECT r.id,r.status,r.quoted_total quotedTotal,r.currency,u.full_name customer,u.email,u.phone_e164 phone,p.avatar_data avatarData,
     ps.name service,ss.name subService,COALESCE(m.full_name,u.full_name) beneficiaryName,
     m.relationship_role beneficiaryRelationship,COALESCE(m.email,u.email) beneficiaryEmail,
     COALESCE(m.phone_e164,u.phone_e164) beneficiaryPhone,r.beneficiary_member_id beneficiaryMemberId
     FROM platform_requests r JOIN users u ON u.id=r.customer_user_id
     LEFT JOIN customer_family_members m ON m.id=r.beneficiary_member_id AND m.customer_user_id=r.customer_user_id
     LEFT JOIN user_profiles p ON p.user_id=u.id LEFT JOIN platform_services ps ON ps.id=r.service_id
     LEFT JOIN service_sub_services ss ON ss.id=r.sub_service_id WHERE r.id=? AND r.assigned_agent_id=?`,
    [id, auth.userId],
  );
  if (!rows[0]) throw deny();
  const [steps] = await db.query<RowDataPacket[]>(
    `SELECT rs.id,rs.name,rs.government_fee governmentFee,rs.company_fee companyFee,rs.vat,rs.total_price totalPrice,
      rs.currency,rs.status,rs.sort_order sortOrder,rs.completed_at completedAt,t.created_at chargedAt
     FROM request_steps rs LEFT JOIN platform_transactions t ON t.reference=CONCAT('STEP-',rs.id)
      AND t.status='completed' AND t.direction='subtraction'
     WHERE rs.request_id=? ORDER BY rs.sort_order,rs.id`,
    [id],
  );
  const [fields] = await db.query<RowDataPacket[]>(
    `SELECT f.id fieldId,f.label,f.field_type fieldType,v.value_text value,
      d.id documentId,d.original_name documentName,d.mime_type documentMime,d.file_data documentData
     FROM request_field_values v JOIN sub_service_request_fields f ON f.id=v.field_id
     LEFT JOIN request_documents d ON d.id=v.document_id
     WHERE v.request_id=? ORDER BY f.sort_order,f.id`, [id]);
  const [documents] = await db.query<RowDataPacket[]>(
    `SELECT DISTINCT d.id,COALESCE(dt.name,d.name) documentType,d.document_number documentNumber,
      d.original_name originalName,d.mime_type mimeType,d.file_data fileData,d.expires_at expiresAt,
      COALESCE(m.full_name,u.full_name) memberName
     FROM request_documents d JOIN users u ON u.id=d.customer_user_id
     LEFT JOIN document_types dt ON dt.id=d.document_type_id
     LEFT JOIN customer_family_members m ON m.id=d.member_id AND m.customer_user_id=d.customer_user_id
     LEFT JOIN request_field_values v ON v.document_id=d.id
     WHERE (d.request_id=? OR v.request_id=?) AND d.customer_user_id=(SELECT customer_user_id FROM platform_requests WHERE id=?)
     ORDER BY d.id`, [id,id,id]);
  return { ...rows[0], steps, fields, documents };
}

export async function documents(auth: Auth, search: string, page = 1) {
  const term=`%${search}%`, limit=10, offset=(page-1)*limit;
  const base=`FROM request_documents d
    JOIN users owner ON owner.id=d.customer_user_id
    LEFT JOIN customer_family_members m ON m.id=d.member_id AND m.customer_user_id=d.customer_user_id
    LEFT JOIN document_types dt ON dt.id=d.document_type_id
    WHERE EXISTS (
      SELECT 1 FROM platform_requests r
      LEFT JOIN request_field_values fv ON fv.request_id=r.id
      WHERE r.assigned_agent_id=? AND (r.id=d.request_id OR fv.document_id=d.id)
    ) AND (COALESCE(dt.name,d.name) LIKE ? OR owner.full_name LIKE ? OR COALESCE(m.full_name,'') LIKE ? OR COALESCE(d.document_number,'') LIKE ? OR COALESCE(d.original_name,'') LIKE ?)`;
  const params=[auth.userId,term,term,term,term,term];
  const [itemsResult,countResult]=await Promise.all([
    db.query<RowDataPacket[]>(`SELECT d.id,d.request_id requestId,COALESCE(dt.name,d.name) documentType,
      d.document_number documentNumber,d.original_name originalName,d.mime_type mimeType,d.file_data fileData,
      d.expires_at expiresAt,d.status,d.created_at createdAt,owner.full_name accountOwner,
      COALESCE(m.full_name,owner.full_name) memberName,
      CASE WHEN m.id IS NULL THEN 'Myself' ELSE m.relationship_role END memberRelationship
      ${base} ORDER BY d.created_at DESC,d.id DESC LIMIT ? OFFSET ?`,[...params,limit,offset]),
    db.query<RowDataPacket[]>(`SELECT COUNT(*) total ${base}`,params),
  ]);
  const total=Number(countResult[0][0]?.total||0);
  return {items:itemsResult[0],page,limit,total,pages:Math.max(1,Math.ceil(total/limit))};
}

export async function transactions(auth: Auth, search: string, page = 1) {
  const term=`%${search}%`,limit=10,offset=(page-1)*limit;
  const base=`FROM platform_transactions t
    JOIN platform_requests r ON r.id=t.request_id AND r.assigned_agent_id=?
    JOIN users owner ON owner.id=r.customer_user_id
    LEFT JOIN customer_family_members m ON m.id=r.beneficiary_member_id AND m.customer_user_id=r.customer_user_id
    LEFT JOIN platform_services ps ON ps.id=r.service_id LEFT JOIN service_sub_services ss ON ss.id=r.sub_service_id
    LEFT JOIN request_steps rs ON t.reference=CONCAT('STEP-',rs.id) AND rs.request_id=r.id
    WHERE t.direction='subtraction' AND t.status IN ('completed','refunded')
    AND (owner.full_name LIKE ? OR owner.email LIKE ? OR COALESCE(owner.phone_e164,'') LIKE ?
      OR COALESCE(m.full_name,'') LIKE ? OR COALESCE(m.email,'') LIKE ? OR COALESCE(m.phone_e164,'') LIKE ?
      OR COALESCE(ps.name,'') LIKE ? OR COALESCE(ss.name,'') LIKE ? OR COALESCE(rs.name,'') LIKE ? OR COALESCE(t.reference,'') LIKE ?)`;
  const params=[auth.userId,term,term,term,term,term,term,term,term,term,term];
  const [itemsResult,countResult,summaryResult]=await Promise.all([
    db.query<RowDataPacket[]>(`SELECT t.id,t.request_id requestId,t.amount,t.currency,t.status,t.reference,t.description,t.created_at createdAt,
      owner.full_name accountOwner,COALESCE(m.full_name,owner.full_name) beneficiaryName,
      ps.name service,ss.name subService,rs.name stepName ${base}
      ORDER BY t.created_at DESC,t.id DESC LIMIT ? OFFSET ?`,[...params,limit,offset]),
    db.query<RowDataPacket[]>(`SELECT COUNT(*) total ${base}`,params),
    db.query<RowDataPacket[]>(`SELECT COUNT(*) transactionCount,COALESCE(SUM(t.amount),0) deductedTotal,
      COALESCE(MAX(t.currency),'AED') currency FROM platform_transactions t
      JOIN platform_requests r ON r.id=t.request_id AND r.assigned_agent_id=?
      WHERE t.direction='subtraction' AND t.status='completed'`,[auth.userId]),
  ]);
  const total=Number(countResult[0][0]?.total||0);
  return {items:itemsResult[0],page,limit,total,pages:Math.max(1,Math.ceil(total/limit)),summary:{count:Number(summaryResult[0][0]?.transactionCount||0),deductedTotal:Number(summaryResult[0][0]?.deductedTotal||0),currency:String(summaryResult[0][0]?.currency||'AED')}};
}
export async function updateRequest(auth: Auth, id: number, status: string) {
  const [r] = await db.execute<ResultSetHeader>(
    "UPDATE platform_requests SET status=? WHERE id=? AND assigned_agent_id=?",
    [status, id, auth.userId],
  );
  if (!r.affectedRows) throw deny();
  await audit(auth, "agent.request_updated", id, { status });
  return { id };
}
export async function updateStep(
  auth: Auth,
  requestId: number,
  stepId: number,
  status: string,
) {
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [stepRows] = await connection.query<RowDataPacket[]>(
      `SELECT rs.id,rs.source_step_id sourceStepId,rs.name,rs.total_price totalPrice,rs.currency,pr.organization_id organizationId,pr.customer_user_id customerUserId
       FROM request_steps rs JOIN platform_requests pr ON pr.id=rs.request_id
       WHERE rs.id=? AND rs.request_id=? AND pr.assigned_agent_id=? FOR UPDATE`,
      [stepId, requestId, auth.userId],
    );
    const current = stepRows[0];
    if (!current) throw deny();
    if (status === "in_progress") {
      const reference = `STEP-${stepId}`;
      const [charged] = await connection.query<RowDataPacket[]>(
        "SELECT id FROM platform_transactions WHERE reference=? AND customer_user_id=? LIMIT 1 FOR UPDATE",
        [reference, current.customerUserId],
      );
      if (!charged.length) {
        await connection.query("SELECT id FROM users WHERE id=? FOR UPDATE", [current.customerUserId]);
        const [balanceRows] = await connection.query<RowDataPacket[]>(
          `SELECT COALESCE(SUM(CASE WHEN direction='income' THEN amount WHEN direction IN ('subtraction','refund') THEN -amount ELSE 0 END),0) balance
           FROM platform_transactions WHERE customer_user_id=? AND organization_id=? AND status='completed'`,
          [current.customerUserId, current.organizationId],
        );
        if (Number(balanceRows[0]?.balance || 0) < Number(current.totalPrice))
          throw Object.assign(new Error("The customer wallet does not have enough balance to start this step."), { statusCode: 409 });
        await connection.execute(
          `INSERT INTO platform_transactions(organization_id,customer_user_id,request_id,direction,payment_method,amount,currency,status,reference,description)
           VALUES (?,?,?,'subtraction','wallet',?,?,'completed',?,?)`,
          [current.organizationId,current.customerUserId,requestId,current.totalPrice,current.currency,reference,`Service step charge: ${current.name}`],
        );
      }
      await connection.execute(
        "UPDATE platform_requests SET status='in_progress',current_step_id=? WHERE id=? AND assigned_agent_id=?",
        [current.sourceStepId || null, requestId, auth.userId],
      );
    }
    await connection.execute(
      "UPDATE request_steps SET status=?,completed_at=IF(?='completed',UTC_TIMESTAMP(6),NULL) WHERE id=? AND request_id=?",
      [status,status,stepId,requestId],
    );
    const [progressRows] = await connection.query<RowDataPacket[]>(
      `SELECT COUNT(*) total,
        SUM(status NOT IN ('completed','skipped')) remaining,
        SUM(status<>'pending') started
       FROM request_steps WHERE request_id=?`,
      [requestId],
    );
    const progress = progressRows[0];
    const allFinished = Number(progress?.total || 0) > 0 && Number(progress?.remaining || 0) === 0;
    const hasStarted = Number(progress?.started || 0) > 0;
    if (allFinished) {
      await connection.execute(
        "UPDATE platform_requests SET status='completed',current_step_id=NULL WHERE id=? AND assigned_agent_id=?",
        [requestId, auth.userId],
      );
    } else if (hasStarted) {
      await connection.execute(
        "UPDATE platform_requests SET status='in_progress',current_step_id=COALESCE(?,current_step_id) WHERE id=? AND assigned_agent_id=?",
        [current.sourceStepId || null, requestId, auth.userId],
      );
    }
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  await audit(auth, "agent.request_step_updated", requestId, {
    stepId,
    status,
  });
  return { id: stepId };
}
