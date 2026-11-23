import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  Clock3,
  Download,
  FileText,
  Headphones,
  ListChecks,
  RefreshCw,
  Search,
  Users,
  X,
} from "lucide-react";
import { api, type AuthResponse } from "../../api";
import type { Profile } from "../../components/profile/ProfileSettings";
import { CustomerSettingsPage } from "../customer/CustomerAccountPages";
import { useI18n } from "../../i18n/I18nContext";
const Avatar = ({ x }: { x: any }) => (
  <span className="table-avatar">
    {x.avatarData ? (
      <img src={x.avatarData} alt="" />
    ) : (
      String(x.fullName || x.customer || "?")
        .split(" ")
        .map((p: string) => p[0])
        .join("")
        .slice(0, 2)
    )}
  </span>
);
const escapeHtml=(value:unknown)=>String(value??"").replace(/[&<>"']/g,(char)=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]!));
function downloadFilledForm(request:any){
  const answers=(request.fields||[]).map((field:any)=>`<tr><th>${escapeHtml(field.label)}</th><td>${escapeHtml(field.fieldType==='document'?(field.documentName||'Uploaded document'):(field.value||'—'))}</td></tr>`).join('');
  const html=`<!doctype html><html><head><meta charset="utf-8"><title>Application ${request.id}</title><style>body{font:14px Arial;color:#17181c;max-width:850px;margin:40px auto;padding:24px}h1{margin-bottom:4px}p{color:#667085}table{width:100%;border-collapse:collapse;margin-top:24px}th,td{border:1px solid #dfe5e7;padding:12px;text-align:left}th{width:35%;background:#effbf9}</style></head><body><h1>Application #${request.id}</h1><p>${escapeHtml(request.service)} · ${escapeHtml(request.subService||'Service request')}</p><table><tr><th>Beneficiary</th><td>${escapeHtml(request.beneficiaryName||request.customer)}</td></tr>${answers}</table></body></html>`;
  const url=URL.createObjectURL(new Blob([html],{type:'text/html'}));const link=document.createElement('a');link.href=url;link.download=`application-${request.id}-filled-form.html`;link.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export function AgentContent({
  user,
  page,
  navigate,
}: {
  user: AuthResponse["user"];
  page: string;
  navigate: (p: string) => void;
}) {
  if (page === "Dashboard")
    return <Dashboard user={user} navigate={navigate} />;
  if (page === "My clients") return <Clients />;
  if (page === "Applications") return <Requests />;
  if (page === "Documents") return <Documents />;
  if (page === "Transactions") return <Transactions />;
  if (page === "Settings") return <CustomerSettingsPage navigate={navigate} variant="agent" />;
  return <Dashboard user={user} navigate={navigate} />;
}

function AgentSettings({navigate}:{navigate:(page:string)=>void}) {
  const {t}=useI18n();
  const [profile,setProfile]=useState<Profile|null>(null),[saved,setSaved]=useState(false),[error,setError]=useState(""),[busy,setBusy]=useState(false);
  useEffect(()=>{api<Profile>("/api/profile").then(setProfile).catch(reason=>setError(reason.message))},[]);
  if(!profile)return <div className="sa-state">{error||t("Loading…")}</div>;
  const preferences={whatsapp:true,expiry:true,ai:true,services:true,agents:true,...profile.notificationPreferences};
  async function submit(event:FormEvent<HTMLFormElement>){event.preventDefault();setBusy(true);setError("");const form=new FormData(event.currentTarget);try{const notificationPreferences={whatsapp:form.get("notifyWhatsapp")==="on",expiry:form.get("notifyExpiry")==="on",ai:form.get("notifyAi")==="on",services:form.get("notifyServices")==="on",agents:form.get("notifyAssignments")==="on"};const updated=await api<Profile>("/api/profile",{method:"PATCH",body:JSON.stringify({fullName:form.get("fullName"),phone:form.get("phone")||null,whatsappPhone:form.get("whatsappPhone")||null,locale:form.get("locale"),avatarData:profile!.avatarData,notificationPreferences})});setProfile(updated);setSaved(true);window.setTimeout(()=>setSaved(false),2500)}catch(reason){setError((reason as Error).message)}finally{setBusy(false)}}
  return <section className="agent-settings-page">
    <header><div><p>{t("Agent workspace")}</p><h1>{t("Settings")}</h1><span>{t("Manage your profile, language and notification preferences.")}</span></div><button type="button" onClick={()=>navigate("Dashboard")}>{t("Back to dashboard")}</button></header>
    {saved&&<p className="sa-success">{t("Settings saved successfully.")}</p>}{error&&<p className="sa-alert">{error}</p>}
    <form onSubmit={submit}>
      <section><div className="agent-settings-section-title"><span>{profile.avatarData?<img src={profile.avatarData} alt=""/>:profile.fullName.split(" ").map(value=>value[0]).join("").slice(0,2)}</span><div><h2>{t("Profile information")}</h2><p>{t("Keep your contact details up to date.")}</p></div></div><div className="agent-settings-grid"><label>{t("Full name")}<input name="fullName" defaultValue={profile.fullName} required/></label><label>{t("Email address")}<input value={profile.email||""} disabled/></label><label>{t("Mobile number")}<input name="phone" defaultValue={profile.phone||""} placeholder="+971501234567"/></label><label>{t("WhatsApp number")}<input name="whatsappPhone" defaultValue={profile.whatsappPhone||""} placeholder="+971501234567"/></label><label>{t("Language")}<select name="locale" defaultValue={profile.locale}><option value="en">English</option><option value="ar">العربية</option><option value="fr">Français</option><option value="ur">اردو</option></select></label><label>{t("Role")}<input value={t("Agent")} disabled/></label></div></section>
      <section><div className="agent-settings-section-title"><i><Headphones/></i><div><h2>{t("Notification settings")}</h2><p>{t("Choose the updates you want to receive.")}</p></div></div><div className="agent-settings-preferences">{[["notifyServices","Service and status updates",preferences.services],["notifyAssignments","New assignment alerts",preferences.agents],["notifyAi","AI assistant replies",preferences.ai],["notifyExpiry","Document expiry reminders",preferences.expiry],["notifyWhatsapp","WhatsApp notifications",preferences.whatsapp]].map(([name,label,checked])=><label key={String(name)}><span><strong>{t(String(label))}</strong><small>{t("Receive this notification when relevant to your assigned work.")}</small></span><input name={String(name)} type="checkbox" defaultChecked={Boolean(checked)}/></label>)}</div></section>
      <footer><button type="button" onClick={()=>navigate("Dashboard")}>{t("Cancel")}</button><button disabled={busy}>{busy?t("Saving…"):t("Save settings")}</button></footer>
    </form>
  </section>
}
function Dashboard({
  user,
  navigate,
}: {
  user: any;
  navigate: (p: string) => void;
}) {
  const { t } = useI18n();
  const [d, setD] = useState<any>();
  useEffect(() => {
    api("/api/agent/overview").then(setD);
  }, []);
  if (!d)
    return (
      <div className="sa-state">
        <RefreshCw className="spin" /> {t("Loading…")}
      </div>
    );
  return (
    <div className="agent-dashboard">
      <section className="dash-heading">
        <div>
          <p>{t("Agent workspace")}</p>
          <h1>
            {t("Good day")}, {user.fullName.split(" ")[0]}
          </h1>
          <span>
            {t("Track your assigned customers and complete service steps.")}
          </span>
        </div>
        <button
          className="primary-action"
          onClick={() => navigate("Applications")}
        >
          {t("Open applications")}
        </button>
      </section>
      <section className="metric-grid">
        <Metric
          icon={Users}
          label={t("Assigned clients")}
          value={d.metrics.clients}
        />
        <Metric
          icon={Clock3}
          label={t("Open applications")}
          value={d.metrics.active}
        />
        <Metric
          icon={CheckCircle2}
          label={t("Completed this month")}
          value={d.metrics.completed}
        />
        <Metric
          icon={Headphones}
          label={t("Total assignments")}
          value={d.metrics.total}
        />
      </section>
      <section className="activity-card agent-pending-card">
        <div className="card-heading">
          <div>
            <h2>{t("Pending applications")}</h2>
            <p>{t("The five latest requests that need your attention")}</p>
          </div>
          <button onClick={() => navigate("Applications")}>{t("View all")}</button>
        </div>
        <div className="agent-pending-head">
          <span>{t("Application")}</span>
          <span>{t("Beneficiary member")}</span>
          <span>{t("Updated")}</span>
          <span>{t("Status")}</span>
        </div>
        <div className="agent-recent agent-pending-list">
          {d.recent.map((x: any) => (
            <button key={x.id} onClick={() => navigate("Applications")}>
              <Avatar x={{ ...x, fullName: x.customer }} />
              <span>
                <strong>
                  #{x.id} · {x.customer}
                </strong>
                <small>
                  {x.service || t("Service")} · {t(x.status)}
                </small>
              </span>
              <span className="agent-request-member">
                <strong>{x.beneficiaryName || x.customer}</strong>
                <small>
                  {x.beneficiaryMemberId
                    ? x.beneficiaryRelationship || t("Member")
                    : t("Myself")}
                </small>
              </span>
              <time>{new Date(x.updatedAt).toLocaleDateString()}</time>
              <b className={`sa-status ${x.status}`}>{t(x.status)}</b>
            </button>
          ))}
          {!d.recent.length && (
            <div className="agent-pending-empty">
              <CheckCircle2 />
              <span>
                <strong>{t("No pending applications")}</strong>
                <small>{t("You are all caught up.")}</small>
              </span>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
function Metric({
  icon: Icon,
  label,
  value,
}: {
  icon: any;
  label: string;
  value: any;
}) {
  return (
    <article className="metric-card">
      <div>
        <p>{label}</p>
        <strong>{value}</strong>
        <span>Live assignment data</span>
      </div>
      <i>
        <Icon />
      </i>
    </article>
  );
}
function Clients() {
  const { t } = useI18n();
  const [items, setItems] = useState<any[]>([]),
    [search, setSearch] = useState(""),
    [page, setPage] = useState(1),
    [meta, setMeta] = useState({ total: 0, pages: 1, clients: 0, activeApplications: 0 }),
    [loading, setLoading] = useState(false);
  const load = useCallback(
    async () => {
      setLoading(true);
      try {
        const r = await api<{items:any[];total:number;pages:number;summary:{clients:number;activeApplications:number}}>(
          `/api/agent/clients?search=${encodeURIComponent(search)}&page=${page}`,
        );
        setItems(r.items);
        setMeta({ total:r.total, pages:r.pages, clients:r.summary.clients, activeApplications:r.summary.activeApplications });
      } finally { setLoading(false); }
    },
    [search, page],
  );
  useEffect(() => {
    const timer = window.setTimeout(load, 300);
    return () => window.clearTimeout(timer);
  }, [load]);
  return (
    <div className="agent-clients-page">
      <Heading
        title={t("My clients")}
        text={t("Customers currently assigned to you.")}
      />
      <section className="agent-client-summary">
        <article>
          <i><Users /></i>
          <span><small>{t("Assigned clients")}</small><strong>{meta.clients}</strong></span>
        </article>
        <article>
          <i><Clock3 /></i>
          <span><small>{t("Active applications")}</small><strong>{meta.activeApplications}</strong></span>
        </article>
      </section>
      <div className="agent-client-searchbar">
        <label>
          <Search />
          <input value={search} onChange={(event)=>{setSearch(event.target.value);setPage(1)}} placeholder={t("Search by name, email or phone number")} />
          {search && <button type="button" onClick={()=>{setSearch("");setPage(1)}} aria-label={t("Clear search")}>×</button>}
        </label>
        <span>{loading?t("Searching…"):`${meta.total} ${t("clients found")}`}</span>
        <button className="agent-client-refresh" onClick={load} disabled={loading}><RefreshCw className={loading?"spin":""}/> {t("Refresh")}</button>
      </div>
      <Table
        heads={[t("Customer"), t("Contact"), t("Applications"), t("Status")]}
        rows={items.map((x) => [
          <div className="user-cell">
            <Avatar x={x} />
            <strong>{x.fullName}</strong>
          </div>,
          <span className="agent-client-contact">
            <a href={`mailto:${x.email}`}>{x.email}</a>
            {x.phone && <a href={`tel:${x.phone}`}>{x.phone}</a>}
          </span>,
          <span className="agent-client-applications">
            <strong>{x.activeRequests || 0}</strong>
            <small>{t("active of")} {x.requests || 0}</small>
          </span>,
          <span className={`sa-status ${x.status}`}>{t(x.status)}</span>,
        ])}
      />
      <nav className="agent-client-pagination" aria-label={t("Client list pages")}>
        <span>{t("Showing up to 10 clients per page")}</span>
        <div>
          <button disabled={page<=1||loading} onClick={()=>setPage(value=>value-1)} aria-label={t("Previous page")}><ChevronLeft/></button>
          <strong>{t("Page")} {page} {t("of")} {meta.pages}</strong>
          <button disabled={page>=meta.pages||loading} onClick={()=>setPage(value=>value+1)} aria-label={t("Next page")}><ChevronRight/></button>
        </div>
      </nav>
    </div>
  );
}
function Requests() {
  const { t } = useI18n();
  const [items, setItems] = useState<any[]>([]),
    [selected, setSelected] = useState<any>(),
    [search, setSearch] = useState(""),
    [page,setPage]=useState(1),
    [pages,setPages]=useState(1),
    [total,setTotal]=useState(0),
    [tab, setTab] = useState<"steps" | "charges" | "details">("steps"),
    [error, setError] = useState("");
  const load = useCallback(
    () => api<{items:any[];pages:number;total:number}>(`/api/agent/requests?search=${encodeURIComponent(search)}&page=${page}`).then((r)=>{setItems(r.items);setPages(r.pages);setTotal(r.total)}),
    [search,page],
  );
  useEffect(() => {
    load();
  }, [load]);
  async function open(id: number) {
    setError("");
    setSelected(await api(`/api/agent/requests/${id}`));
    setTab("steps");
  }
  async function requestStatus(status: string) {
    await api(`/api/agent/requests/${selected.id}`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
    setSelected(await api(`/api/agent/requests/${selected.id}`));
    load();
  }
  async function step(id: number, status: string) {
    setError("");
    try {
      await api(`/api/agent/requests/${selected.id}/steps/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      setSelected(await api(`/api/agent/requests/${selected.id}`));
      load();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  const statusClass = (status: string) => String(status).replace("_", "-");
  return (
    <div className="agent-applications-page">
      <Heading
        title={t("Applications")}
        text={t("Process assigned requests step by step.")}
      />
      <div className="agent-client-searchbar agent-application-search">
        <label><Search/><input value={search} onChange={e=>{setSearch(e.target.value);setPage(1)}} placeholder={t("Search by beneficiary, customer, phone or service")}/>{search&&<button onClick={()=>{setSearch("");setPage(1)}}>×</button>}</label>
        <span>{total} {t("applications found")}</span><button className="agent-client-refresh" onClick={load}><RefreshCw/> {t("Refresh")}</button>
      </div>
      <Table
        heads={[
          "#",
          t("Beneficiary"),
          t("Service"),
          t("Amount"),
          t("Status"),
          t("Actions"),
        ]}
        rows={items.map((x) => [
          x.id,
          <div className="user-cell">
            <Avatar x={{ ...x, fullName: x.beneficiaryName || x.customer }} />
            <span>
              <strong>{x.beneficiaryName || x.customer}</strong>
              {x.beneficiaryMemberId && (
                <small>Account owner: {x.customer}</small>
              )}
            </span>
          </div>,
          <>
            {x.service}
            <small>{x.subService}</small>
          </>,
          `${x.currency} ${Number(x.quotedTotal).toFixed(2)}`,
          <span className={`sa-status ${x.status}`}>{t(x.status)}</span>,
          <button className="sa-text-button" onClick={() => open(x.id)}>
            {t("Open")}
          </button>,
        ])}
      />
      <nav className="agent-client-pagination"><span>{t("Showing up to 10 applications per page")}</span><div><button disabled={page<=1} onClick={()=>setPage(p=>p-1)}><ChevronLeft/></button><strong>{t("Page")} {page} {t("of")} {pages}</strong><button disabled={page>=pages} onClick={()=>setPage(p=>p+1)}><ChevronRight/></button></div></nav>
      {selected && (
        <div
          className="sa-modal-backdrop"
          onMouseDown={() => setSelected(null)}
        >
          <section
            className="application-detail-modal agent-application-detail"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <header>
              <div>
                <span>Application #{selected.id}</span>
                <h2>{selected.beneficiaryName || selected.customer}</h2>
                <p>
                  {selected.service} ·{" "}
                  {selected.subService || "Service request"}
                  {selected.beneficiaryMemberId
                    ? ` · Account owner: ${selected.customer}`
                    : ""}
                </p>
              </div>
              <button aria-label="Close" onClick={() => setSelected(null)}>
                <X />
              </button>
            </header>
            <div className="application-overview">
              <div>
                <small>Status</small>
                <select
                  className={`agent-request-status ${statusClass(selected.status)}`}
                  value={selected.status}
                  onChange={(e) => requestStatus(e.target.value)}
                >
                  {[
                    "pending",
                    "in_progress",
                    "review",
                    "completed",
                    "cancelled",
                  ].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </div>
              <div>
                <small>Beneficiary contact</small>
                <strong>{selected.beneficiaryName || selected.customer}</strong>
                <span className="beneficiary-contact-actions">
                  {selected.beneficiaryPhone && (
                    <>
                      <a
                        href={`https://wa.me/${String(selected.beneficiaryPhone).replace(/\D/g, "")}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        WhatsApp
                      </a>
                      <a href={`tel:${selected.beneficiaryPhone}`}>Call</a>
                    </>
                  )}
                  {selected.beneficiaryEmail && (
                    <a href={`mailto:${selected.beneficiaryEmail}`}>Email</a>
                  )}
                </span>
              </div>
              <div>
                <small>Quoted total</small>
                <strong>
                  {selected.currency} {Number(selected.quotedTotal).toFixed(2)}
                </strong>
              </div>
            </div>
            <nav className="application-detail-tabs">
              <button
                className={tab === "steps" ? "active" : ""}
                onClick={() => setTab("steps")}
              >
                <ListChecks /> Steps
              </button>
              <button
                className={tab === "charges" ? "active" : ""}
                onClick={() => setTab("charges")}
              >
                <CircleDollarSign /> Charges
              </button>
              <button
                className={tab === "details" ? "active" : ""}
                onClick={() => setTab("details")}
              >
                <FileText /> Form &amp; documents
              </button>
            </nav>
            {error && <p className="agent-step-error">{error}</p>}
            {tab === "details" ? (
              <div className="request-submission-detail">
                <header><div><h3>Submitted form</h3><p>Original answers provided with this request.</p></div><button onClick={()=>downloadFilledForm(selected)}><Download/> Download filled form</button></header>
                <div className="submitted-field-list">{(selected.fields||[]).map((field:any)=><div key={field.fieldId}><span><small>{field.fieldType}</small><strong>{field.label}</strong></span><b>{field.fieldType==='document'?(field.documentName||'Uploaded document'):(field.value||'—')}</b></div>)}{!selected.fields?.length&&<div className="empty-list">No form fields were submitted.</div>}</div>
                <header><div><h3>Request documents</h3><p>Documents attached to this application.</p></div></header>
                <div className="request-document-list">{(selected.documents||[]).map((document:any)=><article key={document.id}><i><FileText/></i><span><strong>{document.documentType}</strong><small>{document.memberName} · {document.originalName}</small></span><a href={document.fileData} download={document.originalName}><Download/> Download</a></article>)}{!selected.documents?.length&&<div className="empty-list">No documents attached.</div>}</div>
              </div>
            ) : tab === "steps" ? (
              <div className="application-step-list agent-step-controls">
                {selected.steps.map((x: any, i: number) => (
                  <div key={x.id}>
                    <i>{i + 1}</i>
                    <span>
                      <strong>{x.name}</strong>
                      <small>
                        {x.chargedAt
                          ? "Charge deducted"
                          : "Charge will be deducted when started"}
                      </small>
                    </span>
                    <select
                      value={x.status}
                      onChange={(e) => step(x.id, e.target.value)}
                    >
                      {["pending", "in_progress", "completed", "skipped"].map(
                        (s) => (
                          <option key={s} value={s}>
                            {s.replace("_", " ")}
                          </option>
                        ),
                      )}
                    </select>
                    <b>
                      {x.currency} {Number(x.totalPrice).toFixed(2)}
                    </b>
                  </div>
                ))}
              </div>
            ) : (
              <div className="application-charge-list">
                {selected.steps
                  .filter((x: any) => x.chargedAt)
                  .map((x: any) => (
                    <article key={x.id}>
                      <header>
                        <span>
                          <strong>{x.name}</strong>
                          <small>
                            Step charge deducted when you started this step
                          </small>
                        </span>
                        <b>
                          - {x.currency} {Number(x.totalPrice).toFixed(2)}
                        </b>
                      </header>
                      <dl>
                        <div>
                          <dt>Government fee</dt>
                          <dd>
                            {x.currency} {Number(x.governmentFee).toFixed(2)}
                          </dd>
                        </div>
                        <div>
                          <dt>Company fee</dt>
                          <dd>
                            {x.currency} {Number(x.companyFee).toFixed(2)}
                          </dd>
                        </div>
                        <div>
                          <dt>VAT</dt>
                          <dd>
                            {x.currency} {Number(x.vat).toFixed(2)}
                          </dd>
                        </div>
                      </dl>
                    </article>
                  ))}
                {!selected.steps.some((x: any) => x.chargedAt) && (
                  <div className="empty-list">
                    No charges have been deducted.
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
function Documents() {
  const { t } = useI18n();
  const [items,setItems]=useState<any[]>([]),[search,setSearch]=useState(""),[page,setPage]=useState(1),[pages,setPages]=useState(1),[total,setTotal]=useState(0),[loading,setLoading]=useState(false);
  const load=useCallback(async()=>{setLoading(true);try{const result=await api<{items:any[];pages:number;total:number}>(`/api/agent/documents?search=${encodeURIComponent(search)}&page=${page}`);setItems(result.items);setPages(result.pages);setTotal(result.total)}finally{setLoading(false)}},[search,page]);
  useEffect(()=>{const timer=window.setTimeout(load,300);return()=>window.clearTimeout(timer)},[load]);
  return (
    <div className="agent-documents-page">
      <Heading
        title={t("Documents")}
        text={t("Customer documents connected to your assigned applications.")}
      />
      <div className="agent-client-searchbar">
        <label><Search/><input value={search} onChange={event=>{setSearch(event.target.value);setPage(1)}} placeholder={t("Search by document, member, customer or number")}/>{search&&<button onClick={()=>{setSearch("");setPage(1)}}>×</button>}</label>
        <span>{loading?t("Searching…"):`${total} ${t("documents found")}`}</span><button className="agent-client-refresh" onClick={load} disabled={loading}><RefreshCw className={loading?"spin":""}/> {t("Refresh")}</button>
      </div>
      <div className="agent-document-table">
        <div className="agent-document-head"><span>{t("Document")}</span><span>{t("Beneficiary")}</span><span>{t("Application")}</span><span>{t("Expiry")}</span><span>{t("Status")}</span><span>{t("Actions")}</span></div>
        {items.map(document=><article key={document.id}>
          <span className="agent-document-name"><i><FileText/></i><span><strong>{document.documentType}</strong><small>{document.documentNumber||document.originalName}</small></span></span>
          <span className="agent-document-member"><strong>{document.memberName}</strong><small>{document.memberRelationship}{document.memberName!==document.accountOwner?` · ${document.accountOwner}`:""}</small></span>
          <strong>#{document.requestId||"—"}</strong>
          <span>{document.expiresAt?new Date(document.expiresAt).toLocaleDateString():"—"}</span>
          <em className={`application-status ${String(document.status).replaceAll("_","-")}`}>{document.status}</em>
          <span className="agent-document-actions"><a href={document.fileData} target="_blank" rel="noreferrer">{t("View")}</a><a href={document.fileData} download={document.originalName}><Download/> {t("Download")}</a></span>
        </article>)}
        {!items.length&&!loading&&<div className="agent-pending-empty"><FileText/><span><strong>{t("No assigned documents found")}</strong><small>{t("Documents linked to your applications will appear here.")}</small></span></div>}
      </div>
      <nav className="agent-client-pagination"><span>{t("Showing up to 10 documents per page")}</span><div><button disabled={page<=1} onClick={()=>setPage(p=>p-1)}><ChevronLeft/></button><strong>{t("Page")} {page} {t("of")} {pages}</strong><button disabled={page>=pages} onClick={()=>setPage(p=>p+1)}><ChevronRight/></button></div></nav>
    </div>
  );
}
function Transactions() {
  const { t } = useI18n();
  const [items,setItems]=useState<any[]>([]),[search,setSearch]=useState(""),[page,setPage]=useState(1),[pages,setPages]=useState(1),[total,setTotal]=useState(0),[summary,setSummary]=useState({count:0,deductedTotal:0,currency:"AED"}),[loading,setLoading]=useState(false);
  const load=useCallback(async()=>{setLoading(true);try{const result=await api<{items:any[];pages:number;total:number;summary:{count:number;deductedTotal:number;currency:string}}>(`/api/agent/transactions?search=${encodeURIComponent(search)}&page=${page}`);setItems(result.items);setPages(result.pages);setTotal(result.total);setSummary(result.summary)}finally{setLoading(false)}},[search,page]);
  useEffect(()=>{const timer=window.setTimeout(load,300);return()=>window.clearTimeout(timer)},[load]);
  return (
    <div className="agent-transactions-page">
      <Heading
        title={t("Transactions")}
        text={t("Payments related to your assigned requests.")}
      />
      <section className="agent-client-summary agent-transaction-summary"><article><i><CircleDollarSign/></i><span><small>{t("Total deducted charges")}</small><strong>{summary.currency} {summary.deductedTotal.toFixed(2)}</strong></span></article><article><i><ListChecks/></i><span><small>{t("Charged service steps")}</small><strong>{summary.count}</strong></span></article></section>
      <div className="agent-client-searchbar"><label><Search/><input value={search} onChange={event=>{setSearch(event.target.value);setPage(1)}} placeholder={t("Search by customer, member, service, step or reference")}/>{search&&<button onClick={()=>{setSearch("");setPage(1)}}>×</button>}</label><span>{loading?t("Searching…"):`${total} ${t("transactions found")}`}</span><button className="agent-client-refresh" onClick={load} disabled={loading}><RefreshCw className={loading?"spin":""}/> {t("Refresh")}</button></div>
      <div className="agent-transaction-table">
        <div className="agent-transaction-head"><span>{t("Transaction")}</span><span>{t("Customer / beneficiary")}</span><span>{t("Application")}</span><span>{t("Service step")}</span><span>{t("Date")}</span><span>{t("Amount")}</span></div>
        {items.map(transaction=><article key={transaction.id}>
          <span className="agent-transaction-reference"><i><CircleDollarSign/></i><span><strong>{transaction.reference}</strong><small>{transaction.status}</small></span></span>
          <span className="agent-document-member"><strong>{transaction.beneficiaryName}</strong><small>{transaction.accountOwner}</small></span>
          <span><strong>#{transaction.requestId}</strong><small>{transaction.service} · {transaction.subService||"Service"}</small></span>
          <span><strong>{transaction.stepName||transaction.description}</strong><small>Wallet deduction</small></span>
          <time>{new Date(transaction.createdAt).toLocaleString()}</time>
          <b>- {transaction.currency} {Number(transaction.amount).toFixed(2)}</b>
        </article>)}
        {!items.length&&!loading&&<div className="agent-pending-empty"><CircleDollarSign/><span><strong>{t("No deducted charges found")}</strong><small>{t("Step charges from assigned applications will appear here.")}</small></span></div>}
      </div>
      <nav className="agent-client-pagination"><span>{t("Showing up to 10 transactions per page")}</span><div><button disabled={page<=1} onClick={()=>setPage(p=>p-1)}><ChevronLeft/></button><strong>{t("Page")} {page} {t("of")} {pages}</strong><button disabled={page>=pages} onClick={()=>setPage(p=>p+1)}><ChevronRight/></button></div></nav>
    </div>
  );
}
function Heading({ title, text }: { title: string; text: string }) {
  return (
    <div className="sa-heading">
      <div>
        <h1>{title}</h1>
        <p>{text}</p>
      </div>
    </div>
  );
}
function Toolbar({
  search,
  setSearch,
  load,
}: {
  search: string;
  setSearch: (x: string) => void;
  load: () => void;
}) {
  const { t } = useI18n();
  return (
    <div className="sa-toolbar">
      <label>
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t("Search")}
        />
      </label>
      <button onClick={load}>
        <RefreshCw /> {t("Refresh")}
      </button>
    </div>
  );
}
function Table({ heads, rows }: { heads: string[]; rows: any[][] }) {
  const { t } = useI18n();
  return (
    <div className="sa-table-card">
      <table>
        <thead>
          <tr>
            {heads.map((x) => (
              <th key={x}>{x}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((x, j) => (
                <td key={j}>{x}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <div className="sa-state">{t("No records found")}</div>}
    </div>
  );
}
