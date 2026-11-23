import type { FastifyRequest } from "fastify";
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { db } from "../database/pool.js";
type Auth = FastifyRequest["auth"];
function scope(auth: Auth, requested?: number) {
  if (auth.role === "accountant" && auth.organizationId)
    return auth.organizationId;
  if (
    auth.role === "super_admin" ||
    (auth.role === "accountant" && !auth.organizationId)
  )
    return requested;
  throw Object.assign(new Error("Accounting access required."), {
    statusCode: 403,
  });
}
async function walletUsage(organizationId:number,from?:Date,to?:Date){
  const [transactions]=await db.query<RowDataPacket[]>(`SELECT id,customer_user_id customerId,direction,payment_method paymentMethod,amount,reference,created_at createdAt FROM platform_transactions WHERE organization_id=? AND status='completed' AND created_at<=? ORDER BY customer_user_id,created_at,id`,[organizationId,(to||new Date()).toISOString().slice(0,23).replace("T"," ")]);
  const wallets=new Map<number,{method:"cash"|"gateway";remaining:number}[]>();let usedCash=0,usedGateway=0;
  for(const row of transactions){const customer=Number(row.customerId||0);if(!customer)continue;const queue=wallets.get(customer)||[];wallets.set(customer,queue);
    if(row.direction==="income"){queue.push({method:String(row.paymentMethod)==="cash"?"cash":"gateway",remaining:Number(row.amount)});continue}
    if(row.direction!=="subtraction"||!String(row.reference||"").startsWith("STEP-"))continue;
    let needed=Number(row.amount),cash=0,gateway=0;for(const lot of queue){if(needed<=0)break;const take=Math.min(lot.remaining,needed);lot.remaining-=take;needed-=take;if(lot.method==="cash")cash+=take;else gateway+=take}
    const occurred=new Date(row.createdAt);if((!from||occurred>=from)&&(!to||occurred<=to)){usedCash+=cash;usedGateway+=gateway}
  }
  let unusedCash=0,unusedGateway=0;for(const queue of wallets.values())for(const lot of queue){if(lot.method==="cash")unusedCash+=lot.remaining;else unusedGateway+=lot.remaining}
  return{usedCash,usedGateway,usedTotal:usedCash+usedGateway,unusedCash,unusedGateway,unusedTotal:unusedCash+unusedGateway};
}
export async function dashboard(auth: Auth, requested?: number) {
  const org = scope(auth, requested);
  const [companies, history] = await Promise.all([
    db.query<RowDataPacket[]>(
      `SELECT o.id,o.name,COALESCE(s.commission_rate,0) commissionRate,COALESCE(s.settlement_frequency,'monthly') settlementFrequency,s.next_settlement_at nextSettlementAt,(SELECT MAX(st.period_to) FROM organization_settlements st WHERE st.organization_id=o.id AND st.status<>'cancelled') lastSettledTo FROM organizations o LEFT JOIN organization_accounting_settings s ON s.organization_id=o.id ${org ? "WHERE o.id=?" : ""} ORDER BY o.name`,
      org ? [org] : [],
    ),
    db.query<RowDataPacket[]>(
      `SELECT st.id,st.organization_id organizationId,o.name organization,st.period_from periodFrom,st.period_to periodTo,st.cash_collected cash,st.gateway_collected gateway,st.total_collected total,st.commission_rate commissionRate,st.commission_amount commission,st.settlement_amount settlement,st.status,st.reference,st.created_at createdAt FROM organization_settlements st JOIN organizations o ON o.id=st.organization_id ${org ? "WHERE st.organization_id=?" : ""} ORDER BY st.id DESC LIMIT 50`,
      org ? [org] : [],
    ),
  ]);
  const todayStart=new Date();todayStart.setUTCHours(0,0,0,0);
  const rows = await Promise.all(companies[0].map(async(x: any) => {
    const usage=await walletUsage(Number(x.id),x.lastSettledTo?new Date(x.lastSettledTo):undefined);
    const todayUsage=await walletUsage(Number(x.id),todayStart);
    const commission = (usage.usedTotal * Number(x.commissionRate)) / 100;
    return {
      ...x,...usage,todayUsage,
      cash: usage.usedCash,
      gateway: usage.usedGateway,
      total: usage.usedTotal,
      commission,
      settlement: usage.usedGateway - commission,
      companyOwes: Math.max(0, commission - usage.usedGateway),
    };
  }));
  const aggregate = rows.reduce(
    (a: any, x: any) => ({
      commission: a.commission + x.commission,
      settlement: a.settlement + x.settlement,
      companyOwes: a.companyOwes + x.companyOwes,
      cash: a.cash+x.todayUsage.usedCash,gateway:a.gateway+x.todayUsage.usedGateway,total:a.total+x.todayUsage.usedTotal,
      unusedWallet:a.unusedWallet+x.unusedTotal,
    }),
    { commission: 0, settlement: 0, companyOwes: 0,cash:0,gateway:0,total:0,unusedWallet:0 },
  );
  return {
    today: {
      ...aggregate,
    },
    companies: rows,
    history: history[0],
    global: !org,
  };
}
export async function saveSettings(auth: Auth, data: any) {
  scope(auth, data.organizationId);
  if (auth.role === "accountant" && auth.organizationId)
    throw Object.assign(
      new Error(
        "Only Phynxa accounting can change commission and settlement schedules.",
      ),
      { statusCode: 403 },
    );
  await db.execute(
    `INSERT INTO organization_accounting_settings(organization_id,commission_rate,commission_basis,settlement_frequency,settlement_day,next_settlement_at,updated_by) VALUES (?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE commission_rate=VALUES(commission_rate),commission_basis=VALUES(commission_basis),settlement_frequency=VALUES(settlement_frequency),settlement_day=VALUES(settlement_day),next_settlement_at=VALUES(next_settlement_at),updated_by=VALUES(updated_by)`,
    [
      data.organizationId,
      data.commissionRate,
      data.commissionBasis,
      data.settlementFrequency,
      data.settlementDay || null,
      data.nextSettlementAt || null,
      auth.userId,
    ],
  );
  return { saved: true };
}
export async function createSettlement(auth: Auth, data: any) {
  scope(auth, data.organizationId);
  if (auth.role === "accountant" && auth.organizationId)
    throw Object.assign(
      new Error("Only Phynxa accounting can create settlements."),
      { statusCode: 403 },
    );
  const [setting] = await db.query<RowDataPacket[]>(
    "SELECT commission_rate commissionRate FROM organization_accounting_settings WHERE organization_id=?",
    [data.organizationId],
  );
  const totals=await walletUsage(data.organizationId,new Date(data.periodFrom),new Date(data.periodTo));
  const rate = Number(setting[0]?.commissionRate || 0),
    total = totals.usedTotal,
    gateway = totals.usedGateway,
    commission = (total * rate) / 100,
    amount = gateway - commission,
    status = amount < 0 ? "company_owes" : "pending";
  const [result] = await db.execute<ResultSetHeader>(
    `INSERT INTO organization_settlements(organization_id,period_from,period_to,cash_collected,gateway_collected,total_collected,commission_rate,commission_amount,settlement_amount,status,note,created_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
    [
      data.organizationId,
      data.periodFrom,
      data.periodTo,
      totals.usedCash,
      gateway,
      total,
      rate,
      commission,
      amount,
      status,
      data.note || null,
      auth.userId,
    ],
  );
  return { id: result.insertId, settlement: amount, status };
}
