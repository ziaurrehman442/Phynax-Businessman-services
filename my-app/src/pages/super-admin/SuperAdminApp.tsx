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
import {
  AnalyticsPage,
  AssistantPage,
  BackupsPage,
  GatewayPage,
  NotificationsPage,
  TransactionsPage,
} from "./OperationsPages";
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
  | "Analytics"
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
};
type Service = {
  id: number;
  name: string;
  nameAr?: string;
  nameFr?: string;
  nameUr?: string;
  description?: string;
  status: string;
  createdAt: string;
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
  if (page === "Audit log") return <AuditPage />;
  return <SettingsPage />;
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
  useEffect(load, [load]);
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
              <h2>{t("Payments overview")}</h2>
              <p>{t("Cash, wallet and gateway income")}</p>
            </div>
            <Activity />
          </div>
          <div className="sa-chart-bars">
            {data?.analytics?.paymentMethods?.length ? (
              data.analytics.paymentMethods.map((entry: any) => (
                <i
                  key={entry.method}
                  title={`${entry.method}: AED ${Number(entry.amount).toFixed(2)}`}
                  style={{
                    height: `${Math.max(4, (Number(entry.amount) / Math.max(1, data.analytics.wallet.totalIncome)) * 100)}%`,
                  }}
                />
              ))
            ) : (
              <p className="graph-empty">{t("No transaction data yet")}</p>
            )}
          </div>
          <div className="sa-chart-axis">
            {data?.analytics?.paymentMethods?.map((entry: any) => (
              <span key={entry.method}>{t(entry.method)}</span>
            ))}
          </div>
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
                  <strong>{e.event_type.replaceAll("_", " ")}</strong>
                  <span>
                    {e.actor || "System"} · {fmt(e.created_at)}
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
  useEffect(load, [load]);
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
    [search, setSearch] = useState("");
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
  useEffect(load, [load]);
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
                    <strong>{u.fullName}</strong>
                    <small>{u.email || u.phone || "—"}</small>
                  </td>
                  <td>{u.role}</td>
                  <td>
                    <select
                      value={u.organizationId || ""}
                      onChange={(e) => org(u, e.target.value)}
                    >
                      <option value="">—</option>
                      {orgs.map((o) => (
                        <option value={o.id} key={o.id}>
                          {o.name}
                        </option>
                      ))}
                    </select>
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
    </>
  );
}
function ServicesPage() {
  const { t } = useI18n();
  const [items, setItems] = useState<Service[]>([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [show, setShow] = useState(false);
  const load = useCallback(() => {
    setLoading(true);
    api<{ items: Service[] }>("/api/super-admin/services")
      .then((r) => setItems(r.items))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);
  useEffect(load, [load]);
  async function toggle(s: Service) {
    await api(`/api/super-admin/services/${s.id}`, {
      method: "PATCH",
      body: JSON.stringify({
        status: s.status === "active" ? "inactive" : "active",
      }),
    });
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
                    <strong>{s.name}</strong>
                    <small>{s.description}</small>
                  </td>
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
                      onClick={() => toggle(s)}
                    >
                      {t(s.status === "active" ? "Suspend" : "Activate")}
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
          close={() => setShow(false)}
          done={() => {
            setShow(false);
            load();
          }}
        />
      )}
    </>
  );
}
function ServiceForm({ close, done }: { close: () => void; done: () => void }) {
  const { t } = useI18n();
  const [error, setError] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    try {
      await api("/api/super-admin/services", {
        method: "POST",
        body: JSON.stringify(Object.fromEntries(new FormData(e.currentTarget))),
      });
      done();
    } catch (x) {
      setError((x as Error).message);
    }
  }
  return (
    <Modal title={t("Add service")} onClose={close}>
      <form className="sa-form" onSubmit={submit}>
        <label>
          {t("Service name")}
          <input name="name" required />
        </label>
        <label>
          العربية
          <input name="nameAr" dir="rtl" />
        </label>
        <label>
          Français
          <input name="nameFr" />
        </label>
        <label>
          اردو
          <input name="nameUr" dir="rtl" />
        </label>
        <label>
          {t("Description")}
          <textarea name="description" />
        </label>
        {error && <p className="form-error">{error}</p>}
        <footer>
          <button type="button" onClick={close}>
            {t("Cancel")}
          </button>
          <button className="sa-primary">{t("Create")}</button>
        </footer>
      </form>
    </Modal>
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
  useEffect(load, [load]);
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
                    <strong>{e.eventType}</strong>
                  </td>
                  <td>
                    {e.actor || "System"}
                    <small>{e.actorEmail}</small>
                  </td>
                  <td>
                    {e.entityType} #{e.entityId}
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
