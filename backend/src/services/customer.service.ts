import { storeImage } from "../database/images.js";
import type { FastifyRequest } from "fastify";
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { db } from "../database/pool.js";
import * as admin from "./admin.service.js";
import Stripe from "stripe";
import { decryptSecret } from "../utils/security.js";

async function organization(userId: number) {
  const [rows] = await db.query<RowDataPacket[]>(
    `SELECT organization_id organizationId FROM client_ownerships
     WHERE client_user_id=? AND released_at IS NULL LIMIT 1`,
    [userId],
  );
  const id = Number(rows[0]?.organizationId || 0);
  if (!id)
    throw Object.assign(
      new Error("Your account is not attached to a company yet."),
      { statusCode: 409 },
    );
  return id;
}

export async function overview(userId: number) {
  const org = await organization(userId);
  const [[requests], [documents], [wallet], [agents], [recent]] =
    await Promise.all([
      db.query<RowDataPacket[]>(
        `SELECT COUNT(*) total,SUM(status IN ('pending','in_progress','review')) active,
         SUM(status='completed') completed FROM platform_requests WHERE customer_user_id=? AND organization_id=?`,
        [userId, org],
      ),
      db.query<RowDataPacket[]>(
        "SELECT COUNT(*) total,SUM(expires_at IS NOT NULL AND expires_at <= DATE_ADD(CURDATE(),INTERVAL 30 DAY)) expiring FROM request_documents WHERE customer_user_id=? AND organization_id=?",
        [userId, org],
      ),
      db.query<RowDataPacket[]>(
        `SELECT COALESCE(SUM(CASE WHEN direction='income' THEN amount ELSE -amount END),0) balance
         FROM platform_transactions WHERE customer_user_id=? AND organization_id=? AND status='completed'`,
        [userId, org],
      ),
      db.query<RowDataPacket[]>(
        `SELECT DISTINCT u.id,u.full_name fullName,u.email,p.avatar_data avatarData
         FROM platform_requests r JOIN users u ON u.id=r.assigned_agent_id
         LEFT JOIN user_profiles p ON p.user_id=u.id
         WHERE r.customer_user_id=? AND r.organization_id=?`,
        [userId, org],
      ),
      db.query<RowDataPacket[]>(
        `SELECT r.id,r.status,r.updated_at updatedAt,ps.name service,ss.name subService,a.full_name agent
         FROM platform_requests r JOIN platform_services ps ON ps.id=r.service_id
         LEFT JOIN service_sub_services ss ON ss.id=r.sub_service_id
         LEFT JOIN users a ON a.id=r.assigned_agent_id
         WHERE r.customer_user_id=? AND r.organization_id=? ORDER BY r.updated_at DESC LIMIT 6`,
        [userId, org],
      ),
    ]);
  return {
    metrics: {
      totalRequests: Number(requests[0]?.total || 0),
      activeRequests: Number(requests[0]?.active || 0),
      completedRequests: Number(requests[0]?.completed || 0),
      documents: Number(documents[0]?.total || 0),
      expiringDocuments: Number(documents[0]?.expiring || 0),
      walletBalance: Number(wallet[0]?.balance || 0),
      assignedAgents: agents.length,
    },
    agents,
    recent,
  };
}

export async function catalog(userId: number) {
  return admin.catalog(await organization(userId));
}

export async function requests(userId: number) {
  const org = await organization(userId);
  const [items] = await db.query<RowDataPacket[]>(
    `SELECT r.id,r.status,r.quoted_total quotedTotal,r.currency,r.created_at createdAt,
     ps.name service,ss.name subService,a.full_name agent,p.avatar_data agentAvatar,
     COALESCE(m.full_name,u.full_name) beneficiaryName,m.relationship_role beneficiaryRelationship,
     m.phone_e164 beneficiaryPhone,m.email beneficiaryEmail,r.beneficiary_member_id beneficiaryMemberId
     FROM platform_requests r JOIN platform_services ps ON ps.id=r.service_id
     JOIN users u ON u.id=r.customer_user_id
     LEFT JOIN customer_family_members m ON m.id=r.beneficiary_member_id AND m.customer_user_id=r.customer_user_id
     LEFT JOIN service_sub_services ss ON ss.id=r.sub_service_id
     LEFT JOIN users a ON a.id=r.assigned_agent_id LEFT JOIN user_profiles p ON p.user_id=a.id
     WHERE r.customer_user_id=? AND r.organization_id=? ORDER BY r.id DESC`,
    [userId, org],
  );
  for (const item of items) {
    const [steps] = await db.query<RowDataPacket[]>(
      `SELECT rs.id,rs.name,rs.status,rs.government_fee governmentFee,rs.company_fee companyFee,rs.vat,rs.total_price totalPrice,
        rs.currency,rs.sort_order sortOrder,t.created_at chargedAt
       FROM request_steps rs LEFT JOIN platform_transactions t ON t.reference=CONCAT('STEP-',rs.id)
        AND t.status='completed' AND t.direction='subtraction'
       WHERE rs.request_id=? ORDER BY rs.sort_order,rs.id`,
      [item.id],
    );
    item.steps = steps;
    const [fields] = await db.query<RowDataPacket[]>(
      `SELECT f.id fieldId,f.label,f.field_type fieldType,v.value_text value,
        d.id documentId,d.original_name documentName,d.mime_type documentMime,d.file_data documentData
       FROM request_field_values v JOIN sub_service_request_fields f ON f.id=v.field_id
       LEFT JOIN request_documents d ON d.id=v.document_id
       WHERE v.request_id=? ORDER BY f.sort_order,f.id`, [item.id]);
    const [documents] = await db.query<RowDataPacket[]>(
      `SELECT DISTINCT d.id,COALESCE(dt.name,d.name) documentType,d.document_number documentNumber,
        d.original_name originalName,d.mime_type mimeType,d.file_data fileData,d.expires_at expiresAt,
        COALESCE(m.full_name,u.full_name) memberName
       FROM request_documents d JOIN users u ON u.id=d.customer_user_id
       LEFT JOIN document_types dt ON dt.id=d.document_type_id
       LEFT JOIN customer_family_members m ON m.id=d.member_id AND m.customer_user_id=d.customer_user_id
       LEFT JOIN request_field_values v ON v.document_id=d.id
       WHERE (d.request_id=? OR v.request_id=?) AND d.customer_user_id=? ORDER BY d.id`,
      [item.id,item.id,userId]);
    item.fields = fields;
    item.documents = documents;
  }
  return { items };
}

export async function createRequest(req: FastifyRequest, data: any) {
  const org = await organization(req.auth.userId);
  if (data.memberId) {
    const [member] = await db.query<RowDataPacket[]>(
      "SELECT id FROM customer_family_members WHERE id=? AND customer_user_id=?",
      [data.memberId, req.auth.userId],
    );
    if (!member[0])
      throw Object.assign(new Error("Beneficiary not found."), {
        statusCode: 400,
      });
  }
  return admin.createRequest(
    org,
    { ...data, customerUserId: req.auth.userId, agentId: null },
    req,
  );
}

export async function agents(userId: number) {
  const org = await organization(userId);
  const [items] = await db.query<RowDataPacket[]>(
    `SELECT DISTINCT u.id,u.full_name fullName,u.email,u.phone_e164 phone,p.avatar_data avatarData,
     up.last_seen_at lastSeenAt,CASE WHEN up.connection_count>0 AND up.last_seen_at>=DATE_SUB(UTC_TIMESTAMP(6),INTERVAL 60 SECOND) THEN TRUE ELSE FALSE END online
     FROM platform_requests r JOIN users u ON u.id=r.assigned_agent_id
     LEFT JOIN user_profiles p ON p.user_id=u.id LEFT JOIN user_presence up ON up.user_id=u.id
     WHERE r.customer_user_id=? AND r.organization_id=? ORDER BY u.full_name`,
    [userId, org],
  );
  return { items };
}

export async function documents(userId: number) {
  const org = await organization(userId);
  const [items] = await db.query<RowDataPacket[]>(
    `SELECT d.id,d.document_type_id documentTypeId,d.member_id memberId,d.name,d.document_number documentNumber,d.original_name originalName,d.mime_type mimeType,d.file_data fileData,
     d.status,d.expires_at expiresAt,d.request_id requestId,d.ai_source aiSource,d.extracted_name extractedName,d.created_at createdAt,
     dt.name documentType,COALESCE(m.full_name,owner.full_name) memberName,
     CASE WHEN m.id IS NULL THEN 'Myself' ELSE m.relationship_role END memberRelationship
     FROM request_documents d LEFT JOIN document_types dt ON dt.id=d.document_type_id
     JOIN users owner ON owner.id=d.customer_user_id
     LEFT JOIN customer_family_members m ON m.id=d.member_id AND m.customer_user_id=d.customer_user_id
     WHERE d.customer_user_id=? AND d.organization_id=? ORDER BY d.id DESC`,
    [userId, org],
  );
  return { items };
}

export async function documentTypes(userId: number) {
  const org = await organization(userId);
  const [items] = await db.query<RowDataPacket[]>(
    `SELECT id,name,description,requires_expiry requiresExpiry,accepted_mime_types acceptedMimeTypes
     FROM document_types WHERE active=1 AND (organization_id=? OR organization_id IS NULL)
     ORDER BY organization_id IS NULL,name`,
    [org],
  );
  return { items: items.map((item) => ({ ...item, acceptedMimeTypes: String(item.acceptedMimeTypes).split(",") })) };
}

export async function addDocument(userId: number, data: any) {
  const org = await organization(userId);
  const [allowedTypes] = await db.query<RowDataPacket[]>(
    `SELECT id,requires_expiry requiresExpiry,accepted_mime_types acceptedMimeTypes FROM document_types
     WHERE id=? AND active=1 AND (organization_id=? OR organization_id IS NULL)`,
    [data.documentTypeId, org],
  );
  const documentType = allowedTypes[0];
  if (!documentType) throw Object.assign(new Error("This document type is not accepted by your company."), { statusCode: 400 });
  if (!String(documentType.acceptedMimeTypes).split(",").includes(data.mimeType))
    throw Object.assign(new Error("This file format is not accepted for the selected document type."), { statusCode: 400 });
  if (documentType.requiresExpiry && !data.expiresAt)
    throw Object.assign(new Error("An expiry date is required for this document type."), { statusCode: 400 });
  let expectedName = "";
  if (data.memberId) {
    const [member] = await db.query<RowDataPacket[]>("SELECT full_name fullName FROM customer_family_members WHERE id=? AND customer_user_id=?", [data.memberId, userId]);
    if (!member[0]) throw Object.assign(new Error("Selected member was not found."), { statusCode: 404 });
    expectedName = String(member[0].fullName);
  } else {
    const [owner] = await db.query<RowDataPacket[]>("SELECT full_name fullName FROM users WHERE id=?", [userId]);
    expectedName = String(owner[0]?.fullName || "");
  }
  const normalize = (value: string) => value.toLowerCase().replace(/[^a-z]/g, "");
  if (data.extractedName && expectedName && !data.nameMismatchConfirmed) {
    const found = normalize(data.extractedName), expected = normalize(expectedName);
    if (found !== expected && !found.includes(expected) && !expected.includes(found))
      throw Object.assign(new Error(`This document appears to belong to ${data.extractedName}. Confirm the mismatch before uploading.`), { statusCode: 409 });
  }
  if (data.requestId) {
    const [request] = await db.query<RowDataPacket[]>(
      "SELECT id FROM platform_requests WHERE id=? AND customer_user_id=? AND organization_id=?",
      [data.requestId, userId, org],
    );
    if (!request[0])
      throw Object.assign(new Error("Application not found."), {
        statusCode: 404,
      });
  }
  const [result] = await db.execute<ResultSetHeader>(
    `INSERT INTO request_documents(organization_id,request_id,document_type_id,customer_user_id,member_id,name,document_number,notes,extracted_name,ocr_text,ai_source,name_mismatch_confirmed,original_name,mime_type,file_data,expires_at,status)
     VALUES (?,?,?,?,?,?,?,?,?,?, 'Local OCR',?,?,?,?,?,'pending')
     ON DUPLICATE KEY UPDATE
       id=LAST_INSERT_ID(id),organization_id=VALUES(organization_id),request_id=VALUES(request_id),
       name=VALUES(name),document_number=VALUES(document_number),notes=VALUES(notes),
       extracted_name=VALUES(extracted_name),ocr_text=VALUES(ocr_text),ai_source=VALUES(ai_source),
       name_mismatch_confirmed=VALUES(name_mismatch_confirmed),original_name=VALUES(original_name),
       mime_type=VALUES(mime_type),file_data=VALUES(file_data),expires_at=VALUES(expires_at),
       status='pending',created_at=CURRENT_TIMESTAMP(6)`,
    [
      org,
      data.requestId || null,
      data.documentTypeId,
      userId,
      data.memberId || null,
      data.name,
      data.documentNumber || null,
      data.notes || null,
      data.extractedName || null,
      data.ocrText || null,
      data.nameMismatchConfirmed,
      data.originalName,
      data.mimeType,
      await storeImage(data.fileData, "documents"),
      data.expiresAt || null,
    ],
  );
  await db.execute(
    `UPDATE request_documents SET status=CASE WHEN expires_at<CURDATE() THEN 'expired' WHEN expires_at<=DATE_ADD(CURDATE(),INTERVAL 30 DAY) THEN 'expiring' ELSE status END WHERE id=?`,
    [result.insertId],
  );
  return { id: result.insertId };
}

export async function deleteDocument(userId: number, id: number) {
  const org = await organization(userId);
  const [result] = await db.execute<ResultSetHeader>(
    "DELETE FROM request_documents WHERE id=? AND customer_user_id=? AND organization_id=?",
    [id, userId, org],
  );
  if (!result.affectedRows)
    throw Object.assign(new Error("Document not found."), { statusCode: 404 });
  return { id };
}

export async function replaceDocumentFile(userId: number, id: number, data: any) {
  const org = await organization(userId);
  const [rows] = await db.query<RowDataPacket[]>(
    `SELECT d.id,d.document_type_id documentTypeId,dt.requires_expiry requiresExpiry,dt.accepted_mime_types acceptedMimeTypes
     FROM request_documents d LEFT JOIN document_types dt ON dt.id=d.document_type_id
     WHERE d.id=? AND d.customer_user_id=? AND d.organization_id=?`,
    [id, userId, org],
  );
  const current = rows[0];
  if (!current) throw Object.assign(new Error("Document not found."), { statusCode: 404 });
  if (current.acceptedMimeTypes && !String(current.acceptedMimeTypes).split(",").includes(data.mimeType))
    throw Object.assign(new Error("This file format is not accepted for the selected document type."), { statusCode: 400 });
  const expiresAt = data.expiresAt || null;
  if (current.requiresExpiry && !expiresAt)
    throw Object.assign(new Error("An expiry date is required when replacing this document."), { statusCode: 400 });
  await db.execute(
    `UPDATE request_documents SET original_name=?,mime_type=?,file_data=?,expires_at=?,status=CASE
       WHEN ? IS NOT NULL AND ?<CURDATE() THEN 'expired'
       WHEN ? IS NOT NULL AND ?<=DATE_ADD(CURDATE(),INTERVAL 30 DAY) THEN 'expiring'
       ELSE 'pending' END WHERE id=?`,
    [data.originalName, data.mimeType, await storeImage(data.fileData, "documents"), expiresAt, expiresAt, expiresAt, expiresAt, expiresAt, id],
  );
  return { id, expiresAt };
}

export async function updateDocumentExpiry(userId: number, id: number, expiresAt: string | null) {
  const org = await organization(userId);
  const [result] = await db.execute<ResultSetHeader>(
    `UPDATE request_documents SET expires_at=?,status=CASE
       WHEN ? IS NULL THEN IF(status IN ('expired','expiring'),'pending',status)
       WHEN ?<CURDATE() THEN 'expired'
       WHEN ?<=DATE_ADD(CURDATE(),INTERVAL 30 DAY) THEN 'expiring'
       WHEN status IN ('expired','expiring') THEN 'pending'
       ELSE status END
     WHERE id=? AND customer_user_id=? AND organization_id=?`,
    [expiresAt, expiresAt, expiresAt, expiresAt, id, userId, org],
  );
  if (!result.affectedRows)
    throw Object.assign(new Error("Document not found."), { statusCode: 404 });
  return { id, expiresAt };
}

export async function transactions(userId: number) {
  const org = await organization(userId);
  const [items] = await db.query<RowDataPacket[]>(
    `SELECT id,direction,paymentMethod,amount,currency,status,reference,description,createdAt FROM (
       SELECT CONCAT('TX-',id) id,direction,payment_method paymentMethod,amount,currency,status,reference,description,created_at createdAt
       FROM platform_transactions WHERE customer_user_id=? AND organization_id=?
       UNION ALL
       SELECT CONCAT('BTR-',t.id) id,'income' direction,'bank_transfer' paymentMethod,t.amount,t.currency,t.status,
              CONCAT('BTR-',t.id) reference,CONCAT('Bank transfer to ',b.bank_name) description,t.created_at createdAt
       FROM wallet_bank_transfers t JOIN platform_bank_accounts b ON b.id=t.bank_account_id
       WHERE t.customer_user_id=? AND t.organization_id=? AND t.status<>'approved'
     ) wallet_activity ORDER BY createdAt DESC`,
    [userId, org, userId, org],
  );
  return { items };
}

export async function stripeGateway() {
  const [rows] = await db.query<RowDataPacket[]>(
    "SELECT enabled,publishable_key publishableKey,secret_ciphertext secretCiphertext FROM payment_gateway_settings WHERE gateway='stripe' LIMIT 1",
  );
  const gateway = rows[0];
  if (!gateway?.enabled || !gateway.publishableKey || !gateway.secretCiphertext)
    throw Object.assign(new Error("Stripe payments are not available right now."), { statusCode: 503 });
  return {
    publishableKey: String(gateway.publishableKey),
    stripe: new Stripe(decryptSecret(String(gateway.secretCiphertext))),
  };
}

export async function createWalletPayment(userId: number, amount: number) {
  const org = await organization(userId);
  const gateway = await stripeGateway();
  const intent = await gateway.stripe.paymentIntents.create({
    amount: Math.round(amount * 100),
    currency: "aed",
    automatic_payment_methods: { enabled: true },
    metadata: { purpose: "wallet_top_up", userId: String(userId), organizationId: String(org) },
  });
  await db.execute(
    `INSERT INTO platform_transactions (organization_id,customer_user_id,direction,payment_method,amount,currency,status,reference,description)
     VALUES (?,?,'income','gateway',?,'AED','pending',?,'Wallet top up via Stripe')`,
    [org, userId, amount, intent.id],
  );
  return { clientSecret: intent.client_secret, publishableKey: gateway.publishableKey, paymentIntentId: intent.id };
}

export async function confirmWalletPayment(userId: number, paymentIntentId: string) {
  const org = await organization(userId);
  const { stripe } = await stripeGateway();
  const intent = await stripe.paymentIntents.retrieve(paymentIntentId);
  if (intent.metadata.userId !== String(userId) || intent.metadata.purpose !== "wallet_top_up")
    throw Object.assign(new Error("Stripe payment has not completed."), { statusCode: 409 });
  if (intent.status !== "succeeded") {
    await db.execute("UPDATE platform_transactions SET status='failed' WHERE reference=? AND customer_user_id=?", [intent.id, userId]);
    throw Object.assign(new Error("Stripe payment has not completed."), { statusCode: 409 });
  }
  await db.execute(
    "UPDATE platform_transactions SET status='completed',amount=? WHERE reference=? AND customer_user_id=?",
    [intent.amount_received / 100, intent.id, userId],
  );
  return { success: true, amount: intent.amount_received / 100 };
}

export async function bankAccounts() {
  const [items] = await db.query<RowDataPacket[]>("SELECT id,bank_name bankName,account_name accountName,account_number accountNumber,iban,swift_code swiftCode,instructions FROM platform_bank_accounts WHERE active=1 ORDER BY bank_name");
  return { items };
}

export async function submitBankTransfer(userId: number, data: any) {
  const org = await organization(userId);
  const [bank] = await db.query<RowDataPacket[]>("SELECT id FROM platform_bank_accounts WHERE id=? AND active=1", [data.bankAccountId]);
  if (!bank[0]) throw Object.assign(new Error("Bank account is not available."), { statusCode: 400 });
  if (!/^data:(image\/(jpeg|png|webp)|application\/pdf);base64,/.test(data.receiptData || "")) throw Object.assign(new Error("Upload a JPEG, PNG, WebP, or PDF receipt."), { statusCode: 400 });
  const [result] = await db.execute<ResultSetHeader>(`INSERT INTO wallet_bank_transfers (customer_user_id,organization_id,bank_account_id,amount,receipt_name,receipt_mime,receipt_data) VALUES (?,?,?,?,?,?,?)`, [userId,org,data.bankAccountId,data.amount,String(data.receiptName).slice(0,255),data.receiptMime,await storeImage(data.receiptData, "receipts")]);
  return { id: result.insertId, status: "pending" };
}

export async function members(userId: number) {
  const [items] = await db.query<RowDataPacket[]>(
    `SELECT id,full_name fullName,relationship_role relationshipRole,date_of_birth dateOfBirth,
     gender,nationality,identity_number identityNumber,phone_e164 phone,email,avatar_data avatarData,
     dashboard_access dashboardAccess,created_at createdAt
     FROM customer_family_members WHERE customer_user_id=? ORDER BY id DESC`,
    [userId],
  );
  return { items };
}

export async function saveMember(
  userId: number,
  memberId: number | null,
  data: any,
) {
  const values = [
    data.fullName,
    data.relationshipRole,
    data.dateOfBirth || null,
    data.gender || null,
    data.nationality || null,
    data.identityNumber || null,
    data.phone || null,
    data.email || null,
    await storeImage(data.avatarData, "profiles"),
    data.dashboardAccess ? 1 : 0,
  ];
  if (memberId) {
    const [result] = await db.execute<ResultSetHeader>(
      `UPDATE customer_family_members SET full_name=?,relationship_role=?,date_of_birth=?,gender=?,nationality=?,identity_number=?,phone_e164=?,email=?,avatar_data=?,dashboard_access=? WHERE id=? AND customer_user_id=?`,
      [...values, memberId, userId],
    );
    if (!result.affectedRows)
      throw Object.assign(new Error("Family member not found."), {
        statusCode: 404,
      });
    return { id: memberId };
  }
  const [result] = await db.execute<ResultSetHeader>(
    `INSERT INTO customer_family_members(customer_user_id,full_name,relationship_role,date_of_birth,gender,nationality,identity_number,phone_e164,email,avatar_data,dashboard_access) VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
    [userId, ...values],
  );
  return { id: result.insertId };
}

export async function deleteMember(userId: number, memberId: number) {
  const [result] = await db.execute<ResultSetHeader>(
    "DELETE FROM customer_family_members WHERE id=? AND customer_user_id=?",
    [memberId, userId],
  );
  if (!result.affectedRows)
    throw Object.assign(new Error("Family member not found."), {
      statusCode: 404,
    });
}
