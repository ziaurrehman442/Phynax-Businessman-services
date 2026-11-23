import {
  useCallback,
  useEffect as reactUseEffect,
  useState,
  type DependencyList,
  type FormEvent,
} from "react";
import {
  Activity,
  Building2,
  CheckCircle2,
  Headphones,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import { api, type AuthResponse } from "../../api";
import { useI18n } from "../../i18n/I18nContext";
import { SearchSelect } from "../../components/SearchSelect";
import { CatalogImageInput } from "../../components/CatalogImageInput";
import { DocumentTypesManager } from "../../components/DocumentTypesManager";
import {
  AnalyticsPage,
  AssistantPage,
  BackupsPage,
  GatewayPage,
  NotificationsPage,
  TransactionsPage,
} from "./OperationsPages";
import { SuperAccountingPage } from "./AccountingPage";
const useEffect = (effect: () => unknown, deps: DependencyList) =>
  reactUseEffect(() => {
    effect();
  }, deps);
export type Page =
  | "Dashboard"
  | "Companies"
  | "All customers"
  | "All agents"
  | "Administrators"
  | "Services"
  | "Document types"
  | "Analytics"
  | "Accountants & settlements"
  | "Wallet"
  | "Transactions"
  | "Payment gateway"
  | "AI assistant"
  | "Notifications"
  | "Backups"
  | "Audit log"
  | "System settings";
type Org = {
  id: number;
  name: string;
  slug: string;
  status: string;
  email?: string;
  phone?: string;
  countryCode?: string;
  address?: string;
  admins: number;
  clients: number;
  agents: number;
  created_at: string;
};
type User = {
  id: number;
  fullName: string;
  email: string;
  phone?: string;
  role: string;
  status: string;
  organizationId?: number;
  organizationName?: string;
  assignedAgent?: string;
  createdAt: string;
  avatarData?: string | null;
};
function UserAvatar({
  user,
}: {
  user: { fullName: string; avatarData?: string | null };
}) {
  const initials = user.fullName
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <span className="table-avatar">
      {user.avatarData ? <img src={user.avatarData} alt="" /> : initials}
    </span>
  );
}
type Service = {
  id: number;
  name: string;
  nameAr?: string;
  nameFr?: string;
  nameUr?: string;
  description?: string;
  imageData?: string;
  status: string;
  createdAt: string;
  organizationId?: number;
  organizationName?: string;
};
const fmt = (v: string) =>
  v
    ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(
        new Date(v),
      )
    : "—";
function Heading({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="sa-heading">
      <div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {action}
    </div>
  );
}
function State({
  loading,
  error,
  empty,
}: {
  loading: boolean;
  error: string;
  empty: boolean;
}) {
  const { t } = useI18n();
  if (loading)
    return (
      <div className="sa-state">
        <RefreshCw className="spin" />
        {t("Loading…")}
      </div>
    );
  if (error) return <div className="sa-state error">{error}</div>;
  if (empty) return <div className="sa-state">{t("No records found")}</div>;
  return null;
}
function Modal({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="sa-modal-backdrop" role="presentation">
      <section className="sa-modal" role="dialog" aria-modal="true">
        <header>
          <h2>{title}</h2>
          <button onClick={onClose}>
            <X />
          </button>
        </header>
        {children}
      </section>
    </div>
  );
}
export function SuperAdminApp({
  user,
  onPage,
}: {
  user: AuthResponse["user"];
  onPage?: (page: Page) => void;
}) {
  const [page, setPage] = useState<Page>("Dashboard");
  useEffect(() => onPage?.(page), [page, onPage]);
  return <SuperContent user={user} page={page} navigate={setPage} />;
}
export function SuperContent({
  user,
  page,
  navigate,
}: {
  user: AuthResponse["user"];
  page: Page;
  navigate: (p: Page) => void;
}) {
  if (page === "Dashboard") return <Overview user={user} navigate={navigate} />;
  if (page === "Analytics") return <AnalyticsPage />;
  if (page === "Accountants & settlements") return <SuperAccountingPage />;
  if (page === "Wallet") return <AnalyticsPage walletOnly />;
  if (page === "Transactions") return <TransactionsPage />;
  if (page === "Payment gateway") return <GatewayPage />;
  if (page === "AI assistant") return <AssistantPage />;
  if (page === "Notifications") return <NotificationsPage />;
  if (page === "Backups") return <BackupsPage />;
  if (page === "Companies") return <Companies />;
  if (page === "All customers") return <UsersPage role="user" />;
  if (page === "All agents") return <UsersPage role="agent" />;
  if (page === "Administrators") return <UsersPage role="admin" />;
  if (page === "Services") return <ServicesPage />;
  if (page === "Document types") return <DocumentTypesManager superAdmin />;
  if (page === "Audit log") return <AuditPage />;
  return <SettingsPage />;
}
function RequestsLineChart({
  items = [],
}: {
  items?: { date: string; count: number }[];
}) {
  const max = Math.max(1, ...items.map((item) => Number(item.count)));
  const points = items.map((item, index) => ({
    x: items.length === 1 ? 350 : 32 + (index / (items.length - 1)) * 636,
    y: 205 - (Number(item.count) / max) * 165,
    ...item,
  }));
  const line = points.map((point) => `${point.x},${point.y}`).join(" ");
  const area = points.length
    ? `M ${points[0].x} 205 L ${points.map((point) => `${point.x} ${point.y}`).join(" L ")} L ${points.at(-1)?.x} 205 Z`
    : "";
  return (
    <div className="request-line-chart">
      <div className="request-y-labels">
        <span>{max}</span>
        <span>{Math.round(max / 2)}</span>
        <span>0</span>
      </div>
      <svg
        viewBox="0 0 700 240"
        preserveAspectRatio="none"
        aria-label="User requests during the last seven days"
      >
        <defs>
          <linearGradient id="requestArea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#0798ad" stopOpacity=".24" />
            <stop offset="1" stopColor="#0798ad" stopOpacity=".01" />
          </linearGradient>
        </defs>
        <g className="request-grid">
          <line x1="32" y1="40" x2="668" y2="40" />
          <line x1="32" y1="122" x2="668" y2="122" />
          <line x1="32" y1="205" x2="668" y2="205" />
        </g>
        {area && <path className="request-area" d={area} />}{" "}
        {line && <polyline className="request-line" points={line} />}{" "}
        {points.map((point, index) => (
          <g
            className="request-point"
            style={{ animationDelay: `${0.18 + index * 0.08}s` }}
            key={point.date}
          >
            <circle cx={point.x} cy={point.y} r="5" />
            <title>{`${point.date}: ${point.count} requests`}</title>
          </g>
        ))}
      </svg>
      <div className="request-x-labels">
        {items.map((item) => (
          <span key={item.date}>
            {new Date(`${item.date}T00:00:00Z`).toLocaleDateString(undefined, {
              month: "short",
              day: "numeric",
              timeZone: "UTC",
            })}
          </span>
        ))}
      </div>
    </div>
  );
}

function Overview({
  user,
  navigate,
}: {
  user: AuthResponse["user"];
  navigate: (p: Page) => void;
}) {
  const { t } = useI18n();
  const [data, setData] = useState<any>();
  const [error, setError] = useState("");
  const load = useCallback(
    () =>
      Promise.all([
        api<any>("/api/super-admin/overview"),
        api<any>("/api/super-admin/analytics"),
      ])
        .then(([overview, analytics]) => setData({ ...overview, analytics }))
        .catch((e) => setError(e.message)),
    [],
  );
  useEffect(() => {
    void load();
  }, [load]);
  const h = new Date().getHours();
  const greet = t(
    h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening",
  );
  const m = data?.metrics;
  return (
    <>
      <Heading
        title={`${greet}, ${user.fullName.split(" ")[0]}`}
        description={t("Platform control center")}
        action={
          <button className="sa-primary" onClick={() => navigate("Companies")}>
            <Plus />
            {t("Add company")}
          </button>
        }
      />
      {error && <div className="sa-alert">{error}</div>}
      <div className="sa-metrics">
        <Metric
          icon={Building2}
          label={t("Active companies")}
          value={m ? `${m.activeCompanies}/${m.companies}` : "—"}
        />
        <Metric
          icon={Users}
          label={t("Total customers")}
          value={m?.customers ?? "—"}
        />
        <Metric
          icon={Headphones}
          label={t("Platform agents")}
          value={m?.agents ?? "—"}
        />
        <Metric
          icon={ShieldCheck}
          label={t("Administrators count")}
          value={m?.admins ?? "—"}
        />
      </div>
      <div className="sa-overview-grid">
        <section className="sa-panel">
          <div className="sa-panel-title">
            <div>
              <h2>{t("User requests")}</h2>
              <p>{t("Requests received during the last 7 days")}</p>
            </div>
            <Activity />
          </div>
          <RequestsLineChart items={data?.dailyRequests} />
        </section>
        <section className="sa-panel">
          <div className="sa-panel-title">
            <div>
              <h2>{t("Recent platform activity")}</h2>
              <p>{data?.recentEvents?.length || 0} events</p>
            </div>
          </div>
          <div className="sa-feed">
            {data?.recentEvents?.map((e: any) => (
              <div key={e.id}>
                <i>
                  <CheckCircle2 />
                </i>
                <p>
                  <strong>{t(e.event_type)}</strong>
                  <span>
                    {e.actor || t("System")} · {fmt(e.created_at)}
                  </span>
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
function Metric({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Users;
  label: string;
  value: string | number;
}) {
  return (
    <article>
      <i>
        <Icon />
      </i>
      <div>
        <p>{label}</p>
        <strong>{value}</strong>
      </div>
    </article>
  );
}
function Companies() {
  const { t } = useI18n();
  const [items, setItems] = useState<Org[]>([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [search, setSearch] = useState(""),
    [show, setShow] = useState(false),
    [editing, setEditing] = useState<Org | null>(null),
    [notice, setNotice] = useState("");
  const load = useCallback(() => {
    setLoading(true);
    api<{ items: Org[] }>(
      `/api/super-admin/organizations?search=${encodeURIComponent(search)}`,
    )
      .then((r) => setItems(r.items))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [search]);
  useEffect(() => {
    void load();
  }, [load]);
  async function toggle(o: Org) {
    await api(`/api/super-admin/organizations/${o.id}`, {
      method: "PATCH",
      body: JSON.stringify({
        status: o.status === "active" ? "suspended" : "active",
        email: o.email || null,
        phone: o.phone || null,
        countryCode: o.countryCode || null,
        address: o.address || null,
      }),
    });
    setNotice(t("Updated successfully"));
    load();
  }
  return (
    <>
      <Heading
        title={t("Companies")}
        description={t("View and manage every organization on Phynxa.")}
        action={
          <button className="sa-primary" onClick={() => setShow(true)}>
            <Plus />
            {t("Add company")}
          </button>
        }
      />
      {notice && <div className="sa-success">{notice}</div>}
      <Toolbar search={search} setSearch={setSearch} refresh={load} />
      <div className="sa-table-card">
        <State loading={loading} error={error} empty={!items.length} />
        {!loading && items.length > 0 && (
          <table>
            <thead>
              <tr>
                <th>{t("Company")}</th>
                <th>{t("Customers")}</th>
                <th>{t("Agents")}</th>
                <th>{t("Administrators")}</th>
                <th>{t("Status")}</th>
                <th>{t("Actions")}</th>
              </tr>
            </thead>
            <tbody>
              {items.map((o) => (
                <tr key={o.id}>
                  <td>
                    <strong>{o.name}</strong>
                    <small>
                      {o.slug} · {o.email || "—"}
                    </small>
                  </td>
                  <td>{o.clients}</td>
                  <td>{o.agents}</td>
                  <td>{o.admins}</td>
                  <td>
                    <span className={`sa-status ${o.status}`}>
                      {t(o.status === "active" ? "Active" : "Suspended")}
                    </span>
                  </td>
                  <td>
                    <div className="sa-actions">
                      <button onClick={() => setEditing(o)}>{t("Edit")}</button>
                      <button onClick={() => toggle(o)}>
                        {t(o.status === "active" ? "Suspend" : "Activate")}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {show && (
        <CompanyForm
          close={() => setShow(false)}
          done={() => {
            setShow(false);
            setNotice(t("Company created"));
            load();
          }}
        />
      )}
      {editing && (
        <EditCompany
          org={editing}
          close={() => setEditing(null)}
          done={() => {
            setEditing(null);
            setNotice(t("Updated successfully"));
            load();
          }}
        />
      )}
    </>
  );
}
function Toolbar({
  search,
  setSearch,
  refresh,
}: {
  search: string;
  setSearch: (v: string) => void;
  refresh: () => void;
}) {
  const { t } = useI18n();
  return (
    <div className="sa-toolbar">
      <label>
        <Search />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t("Search")}
        />
      </label>
      <button onClick={refresh}>
        <RefreshCw />
        {t("Refresh")}
      </button>
    </div>
  );
}
function CompanyForm({ close, done }: { close: () => void; done: () => void }) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    const d = Object.fromEntries(new FormData(e.currentTarget));
    try {
      await api("/api/super-admin/organizations", {
        method: "POST",
        body: JSON.stringify(d),
      });
      done();
    } catch (x) {
      setError((x as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Modal title={t("Create company")} onClose={close}>
      <form className="sa-form" onSubmit={submit}>
        <label>
          {t("Company name")}
          <input name="name" required minLength={2} />
        </label>
        <label>
          {t("Slug")}
          <input name="slug" required pattern="[a-z0-9]+(?:-[a-z0-9]+)*" />
        </label>
        <div>
          <label>
            {t("Email")}
            <input name="email" type="email" />
          </label>
          <label>
            Phone
            <input name="phone" placeholder="+971501234567" />
          </label>
        </div>
        <label>
          {t("Admin name")}
          <input name="adminName" required />
        </label>
        <label>
          {t("Admin email")}
          <input name="adminEmail" type="email" required />
        </label>
        <label>
          {t("Temporary password")}
          <input name="adminPassword" type="password" minLength={12} required />
        </label>
        {error && <p className="form-error">{error}</p>}
        <footer>
          <button type="button" onClick={close}>
            {t("Cancel")}
          </button>
          <button className="sa-primary" disabled={busy}>
            {t("Create")}
          </button>
        </footer>
      </form>
    </Modal>
  );
}
function EditCompany({
  org,
  close,
  done,
}: {
  org: Org;
  close: () => void;
  done: () => void;
}) {
  const { t } = useI18n();
  const [error, setError] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.currentTarget));
    try {
      await api(`/api/super-admin/organizations/${org.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          ...d,
          status: org.status,
          phone: d.phone || null,
          email: d.email || null,
          address: d.address || null,
          countryCode: null,
        }),
      });
      done();
    } catch (x) {
      setError((x as Error).message);
    }
  }
  return (
    <Modal title={t("Edit")} onClose={close}>
      <form className="sa-form" onSubmit={submit}>
        <label>
          {t("Company name")}
          <input name="name" defaultValue={org.name} required />
        </label>
        <label>
          {t("Email")}
          <input name="email" type="email" defaultValue={org.email} />
        </label>
        <label>
          Phone
          <input name="phone" defaultValue={org.phone} />
        </label>
        <label>
          Address
          <input name="address" defaultValue={org.address} />
        </label>
        {error && <p className="form-error">{error}</p>}
        <footer>
          <button type="button" onClick={close}>
            {t("Cancel")}
          </button>
          <button className="sa-primary">{t("Save changes")}</button>
        </footer>
      </form>
    </Modal>
  );
}
function UsersPage({ role }: { role: "user" | "agent" | "admin" }) {
  const { t } = useI18n();
  const [items, setItems] = useState<User[]>([]),
    [orgs, setOrgs] = useState<Org[]>([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [search, setSearch] = useState(""),
    [allocationAgent, setAllocationAgent] = useState<User | null>(null);
  const load = useCallback(() => {
    setLoading(true);
    Promise.all([
      api<{ items: User[] }>(
        `/api/super-admin/users?role=${role}&search=${encodeURIComponent(search)}`,
      ),
      api<{ items: Org[] }>("/api/super-admin/organizations?limit=100"),
    ])
      .then(([u, o]) => {
        setItems(u.items);
        setOrgs(o.items);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [role, search]);
  useEffect(() => {
    void load();
  }, [load]);
  async function status(u: User) {
    await api(`/api/super-admin/users/${u.id}`, {
      method: "PATCH",
      body: JSON.stringify({
        status: u.status === "active" ? "suspended" : "active",
      }),
    });
    load();
  }
  async function org(u: User, value: string) {
    if (role === "user")
      await api(`/api/super-admin/users/${u.id}/ownership`, {
        method: "PUT",
        body: JSON.stringify({ organizationId: Number(value), agentId: null }),
      });
    else
      await api(`/api/super-admin/users/${u.id}`, {
        method: "PATCH",
        body: JSON.stringify({ organizationId: Number(value) }),
      });
    load();
  }
  const title =
    role === "user"
      ? "All customers"
      : role === "agent"
        ? "All agents"
        : "Administrators";
  return (
    <>
      <Heading
        title={t(title)}
        description={t("Manage platform users and company ownership.")}
      />
      <Toolbar search={search} setSearch={setSearch} refresh={load} />
      <div className="sa-table-card">
        <State loading={loading} error={error} empty={!items.length} />
        {!loading && items.length > 0 && (
          <table>
            <thead>
              <tr>
                <th>{t("Name")}</th>
                <th>{t("Role")}</th>
                <th>{t("Company")}</th>
                <th>{t("Status")}</th>
                <th>{t("Created")}</th>
                <th>{t("Actions")}</th>
              </tr>
            </thead>
            <tbody>
              {items.map((u) => (
                <tr key={u.id}>
                  <td>
                    <UserAvatar user={u} />
                    <strong>{u.fullName}</strong>
                    <small>{u.email || u.phone || "—"}</small>
                  </td>
                  <td>{u.role}</td>
                  <td>
                    <SearchSelect
                      value={u.organizationId || ""}
                      onChange={(value) => org(u, value)}
                      placeholder="—"
                      searchPlaceholder={t("Search companies…")}
                      options={orgs.map((o) => ({
                        value: o.id,
                        label: o.name,
                        description: o.email || o.slug,
                      }))}
                    />
                    {u.assignedAgent && (
                      <small>
                        {t("Assigned agent")}: {u.assignedAgent}
                      </small>
                    )}
                  </td>
                  <td>
                    <span className={`sa-status ${u.status}`}>
                      {t(u.status === "active" ? "Active" : "Suspended")}
                    </span>
                  </td>
                  <td>{fmt(u.createdAt)}</td>
                  <td>
                    {role === "agent" && (
                      <button
                        className="sa-text-button"
                        disabled={!u.organizationId}
                        onClick={() => setAllocationAgent(u)}
                      >
                        {t("Allocate services")}
                      </button>
                    )}
                    <button
                      className="sa-text-button"
                      onClick={() => status(u)}
                    >
                      {t(u.status === "active" ? "Suspend" : "Activate")}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {allocationAgent && (
        <SuperAdminAgentAllocationModal
          agent={allocationAgent}
          close={() => setAllocationAgent(null)}
        />
      )}
    </>
  );
}

function SuperAdminAgentAllocationModal({ agent, close }: { agent: User; close: () => void }) {
  const { t } = useI18n();
  const [data, setData] = useState<any>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    api<any>(`/api/super-admin/agents/${agent.id}/service-allocations`)
      .then((result) => { setData(result); setSelected(result.subServiceIds); })
      .catch((reason) => setError(reason.message));
  }, [agent.id]);
  async function save() {
    setBusy(true);
    setError("");
    try {
      await api(`/api/super-admin/agents/${agent.id}/service-allocations`, {
        method: "PUT",
        body: JSON.stringify({ subServiceIds: selected }),
      });
      close();
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const available = (data?.available || []).map((service: any) => ({
    ...service,
    subServices: service.subServices.filter((sub: any) => `${service.name} ${sub.name}`.toLowerCase().includes(search.toLowerCase())),
  })).filter((service: any) => service.subServices.length);
  return (
    <Modal title={`${t("Allocate services")} — ${agent.fullName}`} onClose={close}>
      <div className="allocation-modal-body">
        <p>{agent.organizationName || t("Agent company")} · {t("Select one or more services from this company")}</p>
        <label className="allocation-search"><Search /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t("Search services…")} /></label>
        {error && <p className="form-error">{error}</p>}
        <div className="allocation-list">
          {available.map((service: any) => <section key={service.id}><header><strong>{service.name}</strong><button type="button" onClick={() => { const ids = service.subServices.map((sub: any) => Number(sub.id)); setSelected((current) => ids.every((id: number) => current.includes(id)) ? current.filter((id) => !ids.includes(id)) : [...new Set([...current, ...ids])]); }}>{service.subServices.every((sub: any) => selected.includes(Number(sub.id))) ? t("Clear") : t("Select all")}</button></header>{service.subServices.map((sub: any) => <label key={sub.id}><input type="checkbox" checked={selected.includes(Number(sub.id))} onChange={() => setSelected((current) => current.includes(Number(sub.id)) ? current.filter((id) => id !== Number(sub.id)) : [...current, Number(sub.id)])} /><span><strong>{sub.name}</strong><small>{sub.stepCount} {t("workflow steps")}</small></span></label>)}</section>)}
          {data && !available.length && <div className="sa-state">{t("No matching company services")}</div>}
        </div>
      </div>
      <footer className="modal-footer"><button onClick={close}>{t("Cancel")}</button><button className="sa-primary" disabled={busy} onClick={() => void save()}>{busy ? t("Saving…") : t("Save allocations")}</button></footer>
    </Modal>
  );
}
function ServicesPage() {
  const { t } = useI18n();
  const [items, setItems] = useState<Service[]>([]),
    [orgs, setOrgs] = useState<Org[]>([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [show, setShow] = useState(false),
    [editing, setEditing] = useState<Service | null>(null),
    [workflow, setWorkflow] = useState<Service | null>(null);
  const load = useCallback(() => {
    setLoading(true);
    Promise.all([
      api<{ items: Service[] }>("/api/super-admin/services"),
      api<{ items: Org[] }>("/api/super-admin/organizations?limit=100"),
    ])
      .then(([r, o]) => {
        setItems(r.items);
        setOrgs(o.items);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  async function toggle(s: Service) {
    await api(`/api/super-admin/services/${s.id}`, {
      method: "PATCH",
      body: JSON.stringify({
        status: s.status === "active" ? "inactive" : "active",
      }),
    });
    load();
  }
  async function remove(s: Service) {
    if (
      !window.confirm(
        t(`Delete ${s.name}? This also removes its sub-services and steps.`),
      )
    )
      return;
    await api(`/api/super-admin/services/${s.id}`, { method: "DELETE" });
    load();
  }
  return (
    <>
      <Heading
        title={t("Services")}
        description={t("Manage services available across the platform.")}
        action={
          <button className="sa-primary" onClick={() => setShow(true)}>
            <Plus />
            {t("Add service")}
          </button>
        }
      />
      <div className="sa-table-card">
        <State loading={loading} error={error} empty={!items.length} />
        {!loading && items.length > 0 && (
          <table>
            <thead>
              <tr>
                <th>{t("Service name")}</th>
                <th>{t("Company")}</th>
                <th>العربية</th>
                <th>Français</th>
                <th>اردو</th>
                <th>{t("Status")}</th>
                <th>{t("Actions")}</th>
              </tr>
            </thead>
            <tbody>
              {items.map((s) => (
                <tr key={s.id}>
                  <td>
                    <button
                      className="sa-text-button"
                      onClick={() => setEditing(s)}
                    >
                      {t("Edit")}
                    </button>{" "}
                    <strong>{s.name}</strong>
                    <small>{s.description}</small>
                  </td>
                  <td>{s.organizationName || "—"}</td>
                  <td>{s.nameAr || "—"}</td>
                  <td>{s.nameFr || "—"}</td>
                  <td>{s.nameUr || "—"}</td>
                  <td>
                    <span className={`sa-status ${s.status}`}>
                      {t(s.status === "active" ? "Active" : "Inactive")}
                    </span>
                  </td>
                  <td>
                    <button
                      className="sa-text-button"
                      onClick={() => setWorkflow(s)}
                    >
                      {t("Workflow")}
                    </button>{" "}
                    <button
                      className="sa-text-button"
                      onClick={() => toggle(s)}
                    >
                      {t(s.status === "active" ? "Suspend" : "Activate")}
                    </button>{" "}
                    <button
                      className="sa-text-button danger"
                      onClick={() => remove(s)}
                    >
                      {t("Delete")}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {show && (
        <ServiceForm
          organizations={orgs}
          close={() => setShow(false)}
          done={() => {
            setShow(false);
            load();
          }}
        />
      )}
      {editing && (
        <ServiceForm
          service={editing}
          organizations={orgs}
          close={() => setEditing(null)}
          done={() => {
            setEditing(null);
            load();
          }}
        />
      )}
      {workflow && (
        <ServiceWorkflow service={workflow} close={() => setWorkflow(null)} />
      )}
    </>
  );
}
function ServiceForm({
  close,
  done,
  organizations,
  service,
}: {
  close: () => void;
  done: () => void;
  organizations: Org[];
  service?: Service;
}) {
  const { t } = useI18n();
  const [error, setError] = useState(""),
    [organizationId, setOrganizationId] = useState(
      String(service?.organizationId || ""),
    ),
    [imageData, setImageData] = useState(service?.imageData || "");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    try {
      await api(
        service
          ? `/api/super-admin/services/${service.id}`
          : "/api/super-admin/services",
        {
          method: service ? "PATCH" : "POST",
          body: JSON.stringify({
            ...Object.fromEntries(new FormData(e.currentTarget)),
            imageData,
          }),
        },
      );
      done();
    } catch (x) {
      setError((x as Error).message);
    }
  }
  return (
    <Modal title={t(service ? "Edit service" : "Add service")} onClose={close}>
      <form className="sa-form" onSubmit={submit}>
        <label>
          {t("Company")}
          <SearchSelect
            name="organizationId"
            value={organizationId}
            onChange={setOrganizationId}
            required
            placeholder={t("Select company")}
            searchPlaceholder={t("Search companies…")}
            options={organizations.map((o) => ({
              value: o.id,
              label: o.name,
              description: o.email || o.slug,
            }))}
          />
        </label>
        <label>
          {t("Service name")}
          <input name="name" defaultValue={service?.name} required />
        </label>
        <label>
          العربية
          <input name="nameAr" defaultValue={service?.nameAr || ""} dir="rtl" />
        </label>
        <label>
          Français
          <input name="nameFr" defaultValue={service?.nameFr || ""} />
        </label>
        <label>
          اردو
          <input name="nameUr" defaultValue={service?.nameUr || ""} dir="rtl" />
        </label>
        <label>
          {t("Description")}
          <textarea
            name="description"
            defaultValue={service?.description || ""}
          />
        </label>
        <CatalogImageInput value={imageData} onChange={setImageData} label={t("Service image")} />
        {error && <p className="form-error">{error}</p>}
        <footer>
          <button type="button" onClick={close}>
            {t("Cancel")}
          </button>
          <button className="sa-primary">
            {t(service ? "Save changes" : "Create")}
          </button>
        </footer>
      </form>
    </Modal>
  );
}
function ServiceWorkflow({
  service,
  close,
}: {
  service: Service;
  close: () => void;
}) {
  const { t } = useI18n();
  const [data, setData] = useState<any>({ subServices: [] }),
    [documentTypes, setDocumentTypes] = useState<any[]>([]),
    [busy, setBusy] = useState(true),
    [error, setError] = useState("");
  useEffect(() => {
    Promise.all([
      api<any>(`/api/super-admin/services/${service.id}/hierarchy`),
      api<{ items: any[] }>("/api/super-admin/document-types"),
    ])
      .then(([hierarchy, types]) => { setData(hierarchy); setDocumentTypes(types.items); })
      .catch((e) => setError(e.message))
      .finally(() => setBusy(false));
  }, [service.id]);
  const updateSub = (i: number, value: any) =>
    setData((d: any) => ({
      ...d,
      subServices: d.subServices.map((x: any, n: number) =>
        n === i ? { ...x, ...value } : x,
      ),
    }));
  const removeSub = (i: number) =>
    setData((d: any) => ({
      ...d,
      subServices: d.subServices.filter((_: any, n: number) => n !== i),
    }));
  const addStep = (i: number) =>
    updateSub(i, {
      steps: [
        ...(data.subServices[i].steps || []),
        {
          name: "",
          description: "",
          governmentFee: 0,
          companyFee: 0,
          vat: 0,
          totalPrice: 0,
          currency: "AED",
          status: "active",
          sortOrder: (data.subServices[i].steps || []).length,
        },
      ],
    });
  const updateStep = (i: number, j: number, value: any) =>
    updateSub(i, {
      steps: data.subServices[i].steps.map((x: any, n: number) =>
        n === j ? { ...x, ...value } : x,
      ),
    });
  async function save() {
    setError("");
    setBusy(true);
    try {
      await api(`/api/super-admin/services/${service.id}/hierarchy`, {
        method: "PUT",
        body: JSON.stringify({
          subServices: data.subServices.map((s: any, i: number) => ({
            ...s,
            sortOrder: i,
            requestFields: (s.requestFields || []).map((field: any, fieldIndex: number) => ({
              ...field,
              placeholder: field.placeholder ?? "",
              sortOrder: fieldIndex,
              options: field.fieldType === "select" ? field.options || [] : [],
            })),
            steps: (s.steps || []).map((x: any, j: number) => ({
              ...x,
              sortOrder: j,
              totalPrice:
                Number(x.governmentFee || 0) +
                Number(x.companyFee || 0) +
                Number(x.vat || 0),
            })),
          })),
        }),
      });
      close();
    } catch {
      setError(t("Unable to save changes. Please check the form and try again."));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="sa-modal-backdrop">
      <section className="sa-modal workflow-modal">
        <header>
          <div>
            <h2>{service.name}</h2>
            <p>{t("Sub-services, steps and pricing")}</p>
          </div>
          <button onClick={close}>×</button>
        </header>
        {busy && !data.subServices.length ? (
          <div className="sa-state">
            <RefreshCw className="spin" />
          </div>
        ) : (
          <div className="workflow-editor">
            {data.subServices.map((sub: any, i: number) => (
              <section key={sub.id || i}>
                <header>
                  <input
                    value={sub.name}
                    onChange={(e) => updateSub(i, { name: e.target.value })}
                    placeholder={t("Sub-service name")}
                  />
                  <button onClick={() => removeSub(i)}>×</button>
                </header>
                <textarea
                  value={sub.description || ""}
                  onChange={(e) =>
                    updateSub(i, { description: e.target.value })
                  }
                  placeholder={t("Description")}
                />
                <div className="workflow-image">
                  <CatalogImageInput value={sub.imageData} onChange={(imageData) => updateSub(i, { imageData })} label={t("Sub-service image")} />
                </div>
                <div className="request-field-editor">
                  <header><div><b>{t("Customer request fields")}</b><small>{t("All fields and documents are optional for customers")}</small></div><button onClick={() => updateSub(i, { requestFields: [...(sub.requestFields || []), { label: "", fieldType: "text", placeholder: "", options: [], documentTypeId: null, active: true }] })}><Plus /> {t("Add field")}</button></header>
                  {(sub.requestFields || []).map((field: any, fieldIndex: number) => <article key={field.id || fieldIndex}>
                    <input value={field.label} placeholder={t("Field label")} onChange={(event) => updateSub(i, { requestFields: sub.requestFields.map((item: any, index: number) => index === fieldIndex ? { ...item, label: event.target.value } : item) })} />
                    <select value={field.fieldType} onChange={(event) => updateSub(i, { requestFields: sub.requestFields.map((item: any, index: number) => index === fieldIndex ? { ...item, fieldType: event.target.value, documentTypeId: null } : item) })}><option value="text">{t("Text input")}</option><option value="select">{t("Dropdown")}</option><option value="checkbox">{t("Checkbox")}</option><option value="document">{t("Document")}</option></select>
                    {field.fieldType === "select" ? <input value={(field.options || []).join(", ")} placeholder={t("Options separated by commas")} onChange={(event) => updateSub(i, { requestFields: sub.requestFields.map((item: any, index: number) => index === fieldIndex ? { ...item, options: event.target.value.split(",").map((value) => value.trim()).filter(Boolean) } : item) })} /> : field.fieldType === "document" ? <select value={field.documentTypeId || ""} onChange={(event) => updateSub(i, { requestFields: sub.requestFields.map((item: any, index: number) => index === fieldIndex ? { ...item, documentTypeId: event.target.value ? Number(event.target.value) : null } : item) })}><option value="">{t("Select document type")}</option>{documentTypes.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}</select> : <input value={field.placeholder || ""} placeholder={t("Placeholder (optional)")} onChange={(event) => updateSub(i, { requestFields: sub.requestFields.map((item: any, index: number) => index === fieldIndex ? { ...item, placeholder: event.target.value } : item) })} />}
                    <button aria-label={t("Delete field")} onClick={() => updateSub(i, { requestFields: sub.requestFields.filter((_: any, index: number) => index !== fieldIndex) })}>×</button>
                  </article>)}
                </div>
                <div className="workflow-price-head">
                  <b>{t("Steps and pricing")}</b>
                  <button onClick={() => addStep(i)}>
                    <Plus /> {t("Add step")}
                  </button>
                </div>
                {(sub.steps || []).map((step: any, j: number) => (
                  <article key={step.id || j}>
                    <input
                      value={step.name}
                      onChange={(e) =>
                        updateStep(i, j, { name: e.target.value })
                      }
                      placeholder={t("Step name")}
                    />
                    <label>
                      {t("Government fee")}
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={step.governmentFee}
                        onChange={(e) =>
                          updateStep(i, j, { governmentFee: e.target.value })
                        }
                      />
                    </label>
                    <label>
                      {t("Company fee")}
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={step.companyFee}
                        onChange={(e) =>
                          updateStep(i, j, { companyFee: e.target.value })
                        }
                      />
                    </label>
                    <label>
                      {t("VAT")}
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={step.vat}
                        onChange={(e) =>
                          updateStep(i, j, { vat: e.target.value })
                        }
                      />
                    </label>
                    <strong>
                      AED{" "}
                      {(
                        Number(step.governmentFee || 0) +
                        Number(step.companyFee || 0) +
                        Number(step.vat || 0)
                      ).toFixed(2)}
                    </strong>
                    <button
                      onClick={() =>
                        updateSub(i, {
                          steps: sub.steps.filter(
                            (_: any, n: number) => n !== j,
                          ),
                        })
                      }
                    >
                      ×
                    </button>
                  </article>
                ))}
              </section>
            ))}
            <button
              className="add-sub"
              onClick={() =>
                setData((d: any) => ({
                  ...d,
                  subServices: [
                    ...d.subServices,
                    {
                      name: "",
                      description: "",
                      status: "active",
                      sortOrder: d.subServices.length,
                      requestFields: [],
                      steps: [],
                    },
                  ],
                }))
              }
            >
              <Plus /> {t("Add sub-service")}
            </button>
            {error && <div className="app-toast error" role="alert"><span>!</span><div><strong>{t("Save failed")}</strong><p>{error}</p></div><button type="button" onClick={() => setError("")} aria-label={t("Dismiss notification")}>×</button></div>}
            <footer>
              <button onClick={close}>{t("Cancel")}</button>
              <button type="button" className="sa-primary workflow-save" disabled={busy} onClick={save}>
                {busy ? t("Saving…") : t("Save changes")}
              </button>
            </footer>
          </div>
        )}
      </section>
    </div>
  );
}
function AuditPage() {
  const { t } = useI18n();
  const [items, setItems] = useState<any[]>([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [search, setSearch] = useState("");
  const load = useCallback(() => {
    setLoading(true);
    api<{ items: any[] }>(
      `/api/super-admin/audit?search=${encodeURIComponent(search)}`,
    )
      .then((r) => setItems(r.items))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [search]);
  useEffect(() => {
    void load();
  }, [load]);
  return (
    <>
      <Heading
        title={t("Audit log")}
        description={t("Review security and administrative events.")}
      />
      <Toolbar search={search} setSearch={setSearch} refresh={load} />
      <div className="sa-table-card">
        <State loading={loading} error={error} empty={!items.length} />
        {!loading && items.length > 0 && (
          <table>
            <thead>
              <tr>
                <th>{t("Event")}</th>
                <th>{t("Actor")}</th>
                <th>{t("Entity")}</th>
                <th>{t("Date")}</th>
              </tr>
            </thead>
            <tbody>
              {items.map((e) => (
                <tr key={e.id}>
                  <td>
                    <strong>{t(e.eventType)}</strong>
                  </td>
                  <td>
                    {e.actor || t("System")}
                    <small>{e.actorEmail}</small>
                  </td>
                  <td>
                    {t(e.entityType || "platform")} #{e.entityId}
                  </td>
                  <td>{fmt(e.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
function SettingsPage() {
  const { t } = useI18n();
  const [data, setData] = useState<any>(),
    [error, setError] = useState(""),
    [saved, setSaved] = useState(false);
  useEffect(() => {
    api("/api/super-admin/settings")
      .then(setData)
      .catch((e) => setError(e.message));
  }, []);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const value = {
      maintenanceMode: f.get("maintenanceMode") === "on",
      allowPublicSignup: f.get("allowPublicSignup") === "on",
      defaultLanguage: f.get("defaultLanguage"),
      supportEmail: f.get("supportEmail"),
    };
    try {
      setData(
        await api("/api/super-admin/settings", {
          method: "PUT",
          body: JSON.stringify(value),
        }),
      );
      setSaved(true);
    } catch (x) {
      setError((x as Error).message);
    }
  }
  return (
    <>
      <Heading
        title={t("Platform settings")}
        description={t("Configure platform-wide behavior.")}
      />
      {!data ? (
        <State loading={!error} error={error} empty={false} />
      ) : (
        <form className="sa-settings" onSubmit={submit}>
          <label className="sa-switch">
            <span>
              <strong>{t("Maintenance mode")}</strong>
              <small>Temporarily restrict platform activity.</small>
            </span>
            <input
              name="maintenanceMode"
              type="checkbox"
              defaultChecked={data.maintenanceMode}
            />
          </label>
          <label className="sa-switch">
            <span>
              <strong>{t("Allow public signup")}</strong>
              <small>Allow new customers to create accounts.</small>
            </span>
            <input
              name="allowPublicSignup"
              type="checkbox"
              defaultChecked={data.allowPublicSignup}
            />
          </label>
          <label>
            {t("Default language")}
            <select name="defaultLanguage" defaultValue={data.defaultLanguage}>
              <option value="en">English</option>
              <option value="ar">العربية</option>
              <option value="fr">Français</option>
              <option value="ur">اردو</option>
            </select>
          </label>
          <label>
            {t("Support email")}
            <input
              name="supportEmail"
              type="email"
              defaultValue={data.supportEmail}
              required
            />
          </label>
          {saved && <p className="sa-success">{t("Settings saved")}</p>}
          <button className="sa-primary">{t("Save changes")}</button>
        </form>
      )}
    </>
  );
}
