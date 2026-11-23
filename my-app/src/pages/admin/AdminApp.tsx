import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import {
  ArrowRight,
  Headphones,
  PackageSearch,
  Plus,
  RefreshCw,
  Users,
  WalletCards,
} from "lucide-react";
import { api, type AuthResponse } from "../../api";
import { useI18n } from "../../i18n/I18nContext";
import { SearchSelect } from "../../components/SearchSelect";
import { CatalogImageInput } from "../../components/CatalogImageInput";
import { ServiceExplorer } from "../../components/ServiceExplorer";
import { DocumentTypesManager } from "../../components/DocumentTypesManager";
type Page =
  | "Dashboard"
  | "Customers"
  | "Agents"
  | "Accountants"
  | "Services"
  | "Documents"
  | "Applications"
  | "Transactions"
  | "Settings";
const money = (n: number) =>
  new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: "AED",
    maximumFractionDigits: 0,
  }).format(n || 0);
export function AdminContent({
  user,
  page,
  navigate,
}: {
  user: AuthResponse["user"];
  page: Page;
  navigate: (p: string) => void;
}) {
  if (page === "Dashboard")
    return <AdminDashboard user={user} navigate={navigate} />;
  if (page === "Customers" || page === "Agents" || page === "Accountants")
    return <PeoplePage role={page === "Agents" ? "agent" : page === "Accountants" ? "accountant" : "user"} />;
  if (page === "Services") return <ServicesPage />;
  if (page === "Applications") return <RequestsPage />;
  if (page === "Settings") return <SettingsPage />;
  return <SimpleList page={page} />;
}
function AdminDashboard({
  user,
  navigate,
}: {
  user: AuthResponse["user"];
  navigate: (p: string) => void;
}) {
  const { t } = useI18n();
  const [d, setD] = useState<any>();
  const [error, setError] = useState("");
  useEffect(() => {
    api("/api/admin/overview")
      .then(setD)
      .catch((e) => setError(e.message));
  }, []);
  if (error) return <p className="sa-alert">{error}</p>;
  if (!d)
    return (
      <div className="sa-state">
        <RefreshCw className="spin" /> {t("Loading…")}
      </div>
    );
  const max = Math.max(1, ...d.dailyRequests.map((x: any) => x.count));
  return (
    <>
      <section className="dash-heading">
        <div>
          <p>{t("Company workspace")}</p>
          <h1>
            {t("Good day")}, {user.fullName.split(" ")[0]}
          </h1>
          <span>
            {t("Manage your customers, team and daily service operations.")}
          </span>
        </div>
        <button
          className="primary-action"
          onClick={() => navigate("Customers")}
        >
          <Plus /> {t("Add customer")}
        </button>
      </section>
      <section className="metric-grid">
        <Metric
          icon={Users}
          label={t("Total customers")}
          value={d.metrics.customers}
        />
        <Metric
          icon={Headphones}
          label={t("Active agents")}
          value={`${d.metrics.activeAgents}/${d.metrics.agents}`}
        />
        <Metric
          icon={PackageSearch}
          label={t("Open applications")}
          value={d.metrics.activeRequests}
        />
        <Metric
          icon={WalletCards}
          label={t("Company balance")}
          value={money(d.metrics.balance)}
        />
      </section>
      <section className="dashboard-grid">
        <article className="chart-card">
          <div className="card-heading">
            <div>
              <h2>{t("User requests")}</h2>
              <p>{t("Requests received during the last 7 days")}</p>
            </div>
          </div>
          <div className="admin-line-chart">
            <svg viewBox="0 0 700 220" preserveAspectRatio="none">
              <defs>
                <linearGradient id="adminArea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0" stopColor="#079ab0" stopOpacity=".25" />
                  <stop offset="1" stopColor="#079ab0" stopOpacity="0" />
                </linearGradient>
              </defs>
              <polyline
                className="admin-area"
                points={`0,220 ${d.dailyRequests.map((x: any, i: number) => `${(i / 6) * 700},${200 - (x.count / max) * 170}`).join(" ")} 700,220`}
              />
              <polyline
                className="admin-line"
                points={d.dailyRequests
                  .map(
                    (x: any, i: number) =>
                      `${(i / 6) * 700},${200 - (x.count / max) * 170}`,
                  )
                  .join(" ")}
              />
              {d.dailyRequests.map((x: any, i: number) => (
                <circle
                  key={x.date}
                  cx={(i / 6) * 700}
                  cy={200 - (x.count / max) * 170}
                  r="5"
                />
              ))}
            </svg>
            <div>
              {d.dailyRequests.map((x: any) => (
                <span key={x.date}>
                  {new Date(`${x.date}T00:00:00`).toLocaleDateString(
                    undefined,
                    { weekday: "short" },
                  )}
                  <b>{x.count}</b>
                </span>
              ))}
            </div>
          </div>
        </article>
        <article className="side-card">
          <div className="card-heading">
            <div>
              <h2>{t("Agent workload")}</h2>
              <p>{t("Live team assignments")}</p>
            </div>
          </div>
          <div className="side-list">
            {d.agents.map((a: any, i: number) => (
              <div key={a.id}>
                <span>{i + 1}</span>
                <p>
                  {a.name}
                  <small>
                    {a.active} {t("active requests")}
                  </small>
                </p>
                <ArrowRight />
              </div>
            ))}
          </div>
          <button className="wide-link" onClick={() => navigate("Agents")}>
            {t("View all")} <ArrowRight />
          </button>
        </article>
      </section>
    </>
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
        <span>Live company data</span>
      </div>
      <i>
        <Icon />
      </i>
    </article>
  );
}
function PersonAvatar({
  person,
}: {
  person: { fullName: string; avatarData?: string | null };
}) {
  const initials = person.fullName
    .split(" ")
    .map((x) => x[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <span className="table-avatar">
      {person.avatarData ? <img src={person.avatarData} alt="" /> : initials}
    </span>
  );
}
function PeoplePage({ role }: { role: "agent" | "accountant" | "user" }) {
  const { t } = useI18n();
  const [items, setItems] = useState<any[]>([]),
    [agents, setAgents] = useState<any[]>([]),
    [search, setSearch] = useState(""),
    [show, setShow] = useState(false),
    [error, setError] = useState(""),
    [allocationAgent, setAllocationAgent] = useState<any | null>(null);
  const load = useCallback(
    () =>
      api<{ items: any[] }>(
        `/api/admin/users?role=${role}&search=${encodeURIComponent(search)}`,
      )
        .then((r) => setItems(r.items))
        .catch((e) => setError(e.message)),
    [role, search],
  );
  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    if (role === "user")
      api<{ items: any[] }>("/api/admin/users?role=agent").then((r) =>
        setAgents(r.items),
      );
  }, [role]);
  async function patch(id: number, body: any) {
    await api(`/api/admin/users/${id}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    });
    load();
  }
  return (
    <>
      <Heading
        title={role === "agent" ? t("Agents") : role === "accountant" ? t("Accountants") : t("Customers")}
        description={
          role === "agent" || role === "accountant"
            ? t("Manage your company team and workload.")
            : t("Manage customers owned by your company.")
        }
        action={() => setShow(true)}
        actionLabel={role === "agent" ? t("Add agent") : role === "accountant" ? t("Add accountant") : t("Add customer")}
      />
      <Toolbar search={search} setSearch={setSearch} load={load} />
      {error && <p className="sa-alert">{error}</p>}
      <Table
        headers={[
          t("Name"),
          t("Contact"),
          role === "user" ? t("Assigned agent") : t("Last login"),
          t("Status"),
          t("Actions"),
        ]}
        rows={items.map((x) => [
          <div className="user-cell">
            <PersonAvatar person={x} />
            <strong>{x.fullName}</strong>
          </div>,
          <>
            {x.email}
            <small>{x.phone}</small>
          </>,
          role === "user" ? (
            <SearchSelect
              value={x.assignedAgentId || ""}
              onChange={(value) =>
                patch(x.id, { agentId: value ? Number(value) : null })
              }
              placeholder={t("Unassigned")}
              searchPlaceholder={t("Search agents…")}
              options={agents.map((a) => ({
                value: a.id,
                label: a.fullName,
                description: a.email,
              }))}
            />
          ) : x.lastLogin ? (
            new Date(x.lastLogin).toLocaleDateString()
          ) : (
            "—"
          ),
          <span className={`sa-status ${x.status}`}>{t(x.status)}</span>,
          <div className="table-actions">
            {role === "agent" && (
              <button
                className="table-action"
                onClick={() => setAllocationAgent(x)}
              >
                {t("Allocate services")}
              </button>
            )}
            <button
              className="table-action"
              onClick={() =>
                patch(x.id, {
                  status: x.status === "active" ? "suspended" : "active",
                })
              }
            >
              {t(x.status === "active" ? "Suspend" : "Activate")}
            </button>
          </div>,
        ])}
      />
      {show && (
        <UserModal
          role={role}
          close={() => setShow(false)}
          done={() => {
            setShow(false);
            load();
          }}
        />
      )}
      {allocationAgent && (
        <AgentAllocationModal
          agent={allocationAgent}
          close={() => setAllocationAgent(null)}
        />
      )}
    </>
  );
}
function AgentAllocationModal({
  agent,
  close,
}: {
  agent: any;
  close: () => void;
}) {
  const [data, setData] = useState<any>(),
    [selected, setSelected] = useState<number[]>([]),
    [error, setError] = useState("");
  useEffect(() => {
    api<any>(`/api/admin/agents/${agent.id}/service-allocations`)
      .then((r) => {
        setData(r);
        setSelected(r.subServiceIds);
      })
      .catch((e) => setError(e.message));
  }, [agent.id]);
  async function save() {
    try {
      await api(`/api/admin/agents/${agent.id}/service-allocations`, {
        method: "PUT",
        body: JSON.stringify({ subServiceIds: selected }),
      });
      close();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <Modal title={`Services — ${agent.fullName}`} close={close}>
      <div className="allocation-list">
        {error && <p className="form-error">{error}</p>}
        {data?.available.map((service: any) => (
          <section key={service.id}>
            <strong>{service.name}</strong>
            {service.subServices.map((sub: any) => (
              <label key={sub.id}>
                <input
                  type="checkbox"
                  checked={selected.includes(sub.id)}
                  onChange={() =>
                    setSelected((x) =>
                      x.includes(sub.id)
                        ? x.filter((id) => id !== sub.id)
                        : [...x, sub.id],
                    )
                  }
                />
                <span>
                  {sub.name}
                  <small>{sub.steps.length} workflow steps</small>
                </span>
              </label>
            ))}
          </section>
        ))}
      </div>
      <footer className="modal-footer">
        <button onClick={close}>Cancel</button>
        <button className="sa-primary" onClick={save}>
          Save allocations
        </button>
      </footer>
    </Modal>
  );
}
function UserModal({
  role,
  close,
  done,
}: {
  role: "agent" | "accountant" | "user";
  close: () => void;
  done: () => void;
}) {
  const { t } = useI18n();
  const [error, setError] = useState(""),
    [catalog, setCatalog] = useState<any[]>([]),
    [agents, setAgents] = useState<any[]>([]),
    [serviceId, setServiceId] = useState(""),
    [subServiceId, setSubServiceId] = useState(""),
    [agentId, setAgentId] = useState("");
  useEffect(() => {
    if (role === "user")
      Promise.all([
        api<{ items: any[] }>("/api/admin/services/catalog"),
        api<{ items: any[] }>("/api/admin/users?role=agent"),
      ]).then(([s, a]) => {
        setCatalog(s.items);
        setAgents(a.items);
      });
  }, [role]);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    try {
      const d = Object.fromEntries(new FormData(e.currentTarget));
      const created = await api<{ id: number }>("/api/admin/users", {
        method: "POST",
        body: JSON.stringify({ ...d, role }),
      });
      if (role === "user" && d.subServiceId)
        await api("/api/admin/requests", {
          method: "POST",
          body: JSON.stringify({
            customerUserId: created.id,
            serviceId: Number(d.serviceId),
            subServiceId: Number(d.subServiceId),
            agentId: d.agentId ? Number(d.agentId) : null,
            notes: d.notes,
          }),
        });
      done();
    } catch (x) {
      setError((x as Error).message);
    }
  }
  const service = catalog.find((x) => String(x.id) === serviceId);
  return (
    <Modal
      title={role === "agent" ? t("Add agent") : role === "accountant" ? t("Add accountant") : t("Add customer")}
      close={close}
    >
      <form className="sa-form" onSubmit={submit}>
        <label>
          {t("Name")}
          <input name="fullName" required />
        </label>
        <label>
          {t("Email")}
          <input name="email" type="email" required />
        </label>
        <label>
          {t("Phone")}
          <input name="phone" placeholder="+971…" />
        </label>
        <label>
          {t("Temporary password")}
          <input name="password" type="password" minLength={12} required />
        </label>
        {role === "user" && (
          <>
            <hr />
            <strong>{t("Requested service (optional)")}</strong>
            <label>
              {t("Service")}
              <SearchSelect
                name="serviceId"
                value={serviceId}
                onChange={(value) => {
                  setServiceId(value);
                  setSubServiceId("");
                }}
                placeholder={t("Select service")}
                searchPlaceholder={t("Search services…")}
                options={catalog.map((x) => ({
                  value: x.id,
                  label: x.name,
                  description: x.description,
                }))}
              />
            </label>
            <label>
              {t("Sub-service")}
              <SearchSelect
                name="subServiceId"
                value={subServiceId}
                onChange={setSubServiceId}
                placeholder={t("Select sub-service")}
                searchPlaceholder={t("Search sub-services…")}
                options={(service?.subServices || []).map((x: any) => ({
                  value: x.id,
                  label: x.name,
                  description: `${x.steps.length} steps`,
                }))}
              />
            </label>
            <label>
              {t("Assign agent")}
              <SearchSelect
                name="agentId"
                value={agentId}
                onChange={setAgentId}
                placeholder={t("Unassigned")}
                searchPlaceholder={t("Search agents…")}
                options={agents.map((x) => ({
                  value: x.id,
                  label: x.fullName,
                  description: x.email,
                }))}
              />
            </label>
            <label>
              {t("Notes")}
              <textarea name="notes" />
            </label>
          </>
        )}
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
function ServicesPage() {
  const { t } = useI18n();
  const [items, setItems] = useState<any[]>([]),
    [editing, setEditing] = useState<any | null | false>(false),
    [workflow, setWorkflow] = useState<any>(),
    [catalogService, setCatalogService] = useState<any | null>(null);
  const load = () =>
    api<{ items: any[] }>("/api/admin/services").then((r) => setItems(r.items));
  useEffect(() => {
    load();
  }, []);
  async function save(x: any, changes: any) {
    await api("/api/admin/services", {
      method: "PUT",
      body: JSON.stringify({
        serviceId: x.serviceId,
        price: Number(changes.price ?? x.price ?? 0),
        currency: x.currency || "AED",
        status: changes.status ?? x.status,
      }),
    });
    load();
  }
  async function remove(x: any) {
    if (
      !window.confirm(
        t(`Delete ${x.name}? This also removes its sub-services and steps.`),
      )
    )
      return;
    await api(`/api/admin/services/${x.serviceId}`, { method: "DELETE" });
    load();
  }
  return (
    <>
      <Heading
        title={t("Services")}
        description={t("Create and manage services owned by your company.")}
        action={() => setEditing(null)}
        actionLabel={t("Add service")}
      />
      <ServiceExplorer
        services={items}
        selected={catalogService}
        onSelect={setCatalogService}
        onAction={(service) => setWorkflow(service)}
        actionLabel={t("Manage workflow")}
        title={t("Our Business Services")}
        description={t("Services created and managed by your company")}
      />
      <div className="admin-service-management">
        <h2>{t("Service management")}</h2>
        <p>{t("Edit services, pricing, availability and workflow steps.")}</p>
      </div>
      <Table
        headers={[
          t("Service"),
          t("Description"),
          t("Sub-services and prices"),
          t("Status"),
          t("Actions"),
        ]}
        rows={items.map((x) => [
          <strong>{x.name}</strong>,
          x.description || "—",
          <div className="service-price-list">
            {x.subServices?.map((sub: any) => (
              <button key={sub.id} onClick={() => setWorkflow(x)}>
                <span>{sub.name}</span>
                <strong>
                  {sub.currency} {Number(sub.totalPrice || 0).toFixed(2)}
                </strong>
                <small>
                  {sub.stepCount} {t("steps")}
                </small>
              </button>
            ))}
            {!x.subServices?.length && (
              <small>{t("No workflow configured")}</small>
            )}
          </div>,
          <button
            className={`sa-status ${x.status}`}
            onClick={() =>
              save(x, { status: x.status === "active" ? "inactive" : "active" })
            }
          >
            {t(x.status)}
          </button>,
          x.organizationId ? (
            <div className="sa-actions">
              <button onClick={() => setEditing(x)}>{t("Edit")}</button>
              <button onClick={() => setWorkflow(x)}>{t("Workflow")}</button>
              <button className="danger" onClick={() => remove(x)}>
                {t("Delete")}
              </button>
            </div>
          ) : (
            <small>{t("Platform service")}</small>
          ),
        ])}
      />
      {editing !== false && (
        <AdminServiceForm
          service={editing}
          close={() => setEditing(false)}
          done={() => {
            setEditing(false);
            load();
          }}
        />
      )}
      {workflow && (
        <AdminWorkflow
          service={workflow}
          close={() => setWorkflow(null)}
          saved={load}
        />
      )}
    </>
  );
}
function AdminServiceForm({
  service,
  close,
  done,
}: {
  service: any;
  close: () => void;
  done: () => void;
}) {
  const { t } = useI18n();
  const [error, setError] = useState("");
  const [imageData, setImageData] = useState(service?.imageData || "");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.currentTarget));
    try {
      await api(
        service
          ? `/api/admin/services/${service.serviceId}`
          : "/api/admin/services",
        {
          method: service ? "PATCH" : "POST",
          body: JSON.stringify({
            ...d,
            imageData,
            status: service?.platformStatus || "active",
          }),
        },
      );
      done();
    } catch (x) {
      setError((x as Error).message);
    }
  }
  return (
    <Modal title={service ? t("Edit service") : t("Add service")} close={close}>
      <form className="sa-form" onSubmit={submit}>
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
          <button className="sa-primary">{t("Save changes")}</button>
        </footer>
      </form>
    </Modal>
  );
}
function AdminWorkflow({
  service,
  close,
  saved,
}: {
  service: any;
  close: () => void;
  saved: () => void;
}) {
  const { t } = useI18n();
  const [data, setData] = useState<any>({ subServices: [] }),
    [documentTypes, setDocumentTypes] = useState<any[]>([]),
    [busy, setBusy] = useState(true),
    [error, setError] = useState("");
  useEffect(() => {
    Promise.all([
      api<any>(`/api/admin/services/${service.serviceId}/hierarchy`),
      api<{ items: any[] }>("/api/admin/document-types"),
    ])
      .then(([hierarchy, types]) => { setData(hierarchy); setDocumentTypes(types.items); })
      .catch((e) => setError(e.message))
      .finally(() => setBusy(false));
  }, [service.serviceId]);
  const sub = (i: number, v: any) =>
    setData((d: any) => ({
      ...d,
      subServices: d.subServices.map((x: any, n: number) =>
        n === i ? { ...x, ...v } : x,
      ),
    }));
  const step = (i: number, j: number, v: any) =>
    sub(i, {
      steps: data.subServices[i].steps.map((x: any, n: number) =>
        n === j ? { ...x, ...v } : x,
      ),
    });
  async function save() {
    setBusy(true);
    try {
      await api(`/api/admin/services/${service.serviceId}/hierarchy`, {
        method: "PUT",
        body: JSON.stringify({
          subServices: data.subServices.map((s: any, i: number) => ({
            ...s,
            sortOrder: i,
            requestFields: (s.requestFields || []).map((field: any, fieldIndex: number) => ({ ...field, sortOrder: fieldIndex, options: field.fieldType === "select" ? field.options || [] : [] })),
            steps: s.steps.map((x: any, j: number) => ({
              ...x,
              sortOrder: j,
              totalPrice:
                Number(x.governmentFee || 0) +
                Number(x.companyFee || 0) +
                Number(x.vat || 0),
              currency: x.currency || "AED",
              status: x.status || "active",
            })),
          })),
        }),
      });
      await saved();
      close();
    } catch (x) {
      setError((x as Error).message);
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
            {data.subServices.map((s: any, i: number) => (
              <section key={s.id || i}>
                <header>
                  <input
                    value={s.name}
                    onChange={(e) => sub(i, { name: e.target.value })}
                    placeholder={t("Sub-service name")}
                  />
                  <button
                    onClick={() =>
                      setData((d: any) => ({
                        ...d,
                        subServices: d.subServices.filter(
                          (_: any, n: number) => n !== i,
                        ),
                      }))
                    }
                  >
                    ×
                  </button>
                </header>
                <div className="sub-service-total">
                  <span>{t("Sub-service total")}</span>
                  <strong>
                    {s.steps[0]?.currency || "AED"}{" "}
                    {s.steps
                      .reduce(
                        (total: number, current: any) =>
                          total +
                          Number(current.governmentFee || 0) +
                          Number(current.companyFee || 0) +
                          Number(current.vat || 0),
                        0,
                      )
                      .toFixed(2)}
                  </strong>
                </div>
                <textarea
                  value={s.description || ""}
                  onChange={(e) => sub(i, { description: e.target.value })}
                />
                <div className="workflow-image">
                  <CatalogImageInput value={s.imageData} onChange={(imageData) => sub(i, { imageData })} label={t("Sub-service image")} />
                </div>
                <div className="request-field-editor">
                  <header><div><b>{t("Customer request fields")}</b><small>{t("All fields and documents are optional for customers")}</small></div><button onClick={() => sub(i, { requestFields: [...(s.requestFields || []), { label: "", fieldType: "text", placeholder: "", options: [], documentTypeId: null, active: true }] })}><Plus /> {t("Add field")}</button></header>
                  {(s.requestFields || []).map((field: any, fieldIndex: number) => <article key={field.id || fieldIndex}>
                    <input value={field.label} placeholder={t("Field label")} onChange={(event) => sub(i, { requestFields: s.requestFields.map((item: any, index: number) => index === fieldIndex ? { ...item, label: event.target.value } : item) })} />
                    <select value={field.fieldType} onChange={(event) => sub(i, { requestFields: s.requestFields.map((item: any, index: number) => index === fieldIndex ? { ...item, fieldType: event.target.value, documentTypeId: null } : item) })}><option value="text">{t("Text input")}</option><option value="select">{t("Dropdown")}</option><option value="checkbox">{t("Checkbox")}</option><option value="document">{t("Document")}</option></select>
                    {field.fieldType === "select" ? <input value={(field.options || []).join(", ")} placeholder={t("Options separated by commas")} onChange={(event) => sub(i, { requestFields: s.requestFields.map((item: any, index: number) => index === fieldIndex ? { ...item, options: event.target.value.split(",").map((value) => value.trim()).filter(Boolean) } : item) })} /> : field.fieldType === "document" ? <select value={field.documentTypeId || ""} onChange={(event) => sub(i, { requestFields: s.requestFields.map((item: any, index: number) => index === fieldIndex ? { ...item, documentTypeId: event.target.value ? Number(event.target.value) : null } : item) })}><option value="">{t("Select document type")}</option>{documentTypes.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}</select> : <input value={field.placeholder || ""} placeholder={t("Placeholder (optional)")} onChange={(event) => sub(i, { requestFields: s.requestFields.map((item: any, index: number) => index === fieldIndex ? { ...item, placeholder: event.target.value } : item) })} />}
                    <button aria-label={t("Delete field")} onClick={() => sub(i, { requestFields: s.requestFields.filter((_: any, index: number) => index !== fieldIndex) })}>×</button>
                  </article>)}
                </div>
                <div className="workflow-price-head">
                  <b>{t("Steps and pricing")}</b>
                  <button
                    onClick={() =>
                      sub(i, {
                        steps: [
                          ...s.steps,
                          {
                            name: "",
                            governmentFee: 0,
                            companyFee: 0,
                            vat: 0,
                            currency: "AED",
                            status: "active",
                          },
                        ],
                      })
                    }
                  >
                    <Plus /> {t("Add step")}
                  </button>
                </div>
                {s.steps.map((x: any, j: number) => (
                  <article key={x.id || j}>
                    <input
                      value={x.name}
                      onChange={(e) => step(i, j, { name: e.target.value })}
                      placeholder={t("Step name")}
                    />
                    <label>
                      {t("Government fee")}
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={x.governmentFee}
                        onChange={(e) =>
                          step(i, j, { governmentFee: e.target.value })
                        }
                      />
                    </label>
                    <label>
                      {t("Company fee")}
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={x.companyFee}
                        onChange={(e) =>
                          step(i, j, { companyFee: e.target.value })
                        }
                      />
                    </label>
                    <label>
                      {t("VAT")}
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={x.vat}
                        onChange={(e) => step(i, j, { vat: e.target.value })}
                      />
                    </label>
                    <strong>
                      AED{" "}
                      {(
                        Number(x.governmentFee || 0) +
                        Number(x.companyFee || 0) +
                        Number(x.vat || 0)
                      ).toFixed(2)}
                    </strong>
                    <button
                      onClick={() =>
                        sub(i, {
                          steps: s.steps.filter((_: any, n: number) => n !== j),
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
                    { name: "", description: "", status: "active", requestFields: [], steps: [] },
                  ],
                }))
              }
            >
              <Plus /> {t("Add sub-service")}
            </button>
            {error && <p className="form-error">{error}</p>}
            <footer>
              <button onClick={close}>{t("Cancel")}</button>
              <button className="sa-primary" onClick={save} disabled={busy}>
                {t("Save changes")}
              </button>
            </footer>
          </div>
        )}
      </section>
    </div>
  );
}
function RequestsPage() {
  const { t } = useI18n();
  const [items, setItems] = useState<any[]>([]),
    [agents, setAgents] = useState<any[]>([]),
    [customers, setCustomers] = useState<any[]>([]),
    [catalog, setCatalog] = useState<any[]>([]),
    [search, setSearch] = useState(""),
    [show, setShow] = useState(false),
    [serviceId, setServiceId] = useState(""),
    [customerId, setCustomerId] = useState(""),
    [subServiceId, setSubServiceId] = useState(""),
    [agentId, setAgentId] = useState("");
  const load = useCallback(
    () =>
      api<{ items: any[] }>(
        `/api/admin/requests?search=${encodeURIComponent(search)}`,
      ).then((r) => setItems(r.items)),
    [search],
  );
  useEffect(() => {
    load();
    Promise.all([
      api<{ items: any[] }>("/api/admin/users?role=agent"),
      api<{ items: any[] }>("/api/admin/users?role=user"),
      api<{ items: any[] }>("/api/admin/services/catalog"),
    ]).then(([a, c, s]) => {
      setAgents(a.items);
      setCustomers(c.items);
      setCatalog(s.items);
    });
  }, [load]);
  const patch = async (id: number, d: any) => {
    await api(`/api/admin/requests/${id}`, {
      method: "PATCH",
      body: JSON.stringify(d),
    });
    load();
  };
  const selectedService = catalog.find((x) => String(x.id) === serviceId);
  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.currentTarget));
    await api("/api/admin/requests", {
      method: "POST",
      body: JSON.stringify({
        customerUserId: Number(d.customerUserId),
        serviceId: Number(d.serviceId),
        subServiceId: Number(d.subServiceId),
        agentId: d.agentId ? Number(d.agentId) : null,
        notes: d.notes,
      }),
    });
    setShow(false);
    load();
  }
  return (
    <>
      <Heading
        title={t("Applications")}
        description={t("Assign agents and track every customer request.")}
        action={() => setShow(true)}
        actionLabel={t("New application")}
      />
      <Toolbar search={search} setSearch={setSearch} load={load} />
      <Table
        headers={[
          "#",
          t("Customer"),
          t("Service"),
          t("Agent"),
          t("Status"),
          t("Date"),
        ]}
        rows={items.map((x) => [
          x.id,
          <strong>{x.customer}</strong>,
          x.service || "—",
          <SearchSelect
            value={x.agentId || ""}
            onChange={(value) =>
              patch(x.id, { agentId: value ? Number(value) : null })
            }
            placeholder={t("Unassigned")}
            searchPlaceholder={t("Search agents…")}
            options={agents.map((a) => ({
              value: a.id,
              label: a.fullName,
              description: a.email,
            }))}
          />,
          <select
            value={x.status}
            onChange={(e) => patch(x.id, { status: e.target.value })}
          >
            {["pending", "in_progress", "review", "completed", "cancelled"].map(
              (s) => (
                <option key={s}>{s}</option>
              ),
            )}
          </select>,
          new Date(x.createdAt).toLocaleDateString(),
        ])}
      />
      {show && (
        <Modal title={t("New application")} close={() => setShow(false)}>
          <form className="sa-form" onSubmit={create}>
            <label>
              {t("Customer")}
              <SearchSelect
                name="customerUserId"
                value={customerId}
                onChange={setCustomerId}
                required
                placeholder={t("Select customer")}
                searchPlaceholder={t("Search customers…")}
                options={customers.map((x) => ({
                  value: x.id,
                  label: x.fullName,
                  description: x.email || x.phone,
                }))}
              />
            </label>
            <label>
              {t("Service")}
              <SearchSelect
                name="serviceId"
                value={serviceId}
                onChange={(value) => {
                  setServiceId(value);
                  setSubServiceId("");
                }}
                required
                placeholder={t("Select service")}
                searchPlaceholder={t("Search services…")}
                options={catalog.map((x) => ({
                  value: x.id,
                  label: x.name,
                  description: x.description,
                }))}
              />
            </label>
            <label>
              {t("Sub-service")}
              <SearchSelect
                name="subServiceId"
                value={subServiceId}
                onChange={setSubServiceId}
                required
                placeholder={t("Select sub-service")}
                searchPlaceholder={t("Search sub-services…")}
                options={(selectedService?.subServices || []).map((x: any) => ({
                  value: x.id,
                  label: x.name,
                  description: `${x.steps.length} steps · ${x.steps[0]?.currency || "AED"} ${x.steps.reduce((n: number, s: any) => n + Number(s.totalPrice), 0).toFixed(2)}`,
                }))}
              />
            </label>
            <label>
              {t("Agent")}
              <SearchSelect
                name="agentId"
                value={agentId}
                onChange={setAgentId}
                placeholder={t("Unassigned")}
                searchPlaceholder={t("Search agents…")}
                options={agents.map((x) => ({
                  value: x.id,
                  label: x.fullName,
                  description: x.email,
                }))}
              />
            </label>
            <label>
              {t("Notes")}
              <textarea name="notes" />
            </label>
            <footer>
              <button type="button" onClick={() => setShow(false)}>
                {t("Cancel")}
              </button>
              <button className="sa-primary">{t("Create")}</button>
            </footer>
          </form>
        </Modal>
      )}
    </>
  );
}
function SimpleList({ page }: { page: string }) {
  const { t } = useI18n();
  const key = page === "Documents" ? "documents" : "transactions";
  const [items, setItems] = useState<any[]>([]),
    [search, setSearch] = useState("");
  const load = useCallback(
    () =>
      api<{ items: any[] }>(
        `/api/admin/${key}?search=${encodeURIComponent(search)}`,
      ).then((r) => setItems(r.items)),
    [key, search],
  );
  useEffect(() => {
    load();
  }, [load]);
  return (
    <>
      <Heading
        title={t(page)}
        description={
          page === "Documents"
            ? t("Review customer documents in your company.")
            : t("Company cash, wallet and gateway activity.")
        }
      />
      <Toolbar search={search} setSearch={setSearch} load={load} />
      {page === "Documents" && <DocumentTypesManager />}
      {page === "Documents" ? (
        <Table
          headers={[
            t("Document"),
            t("Customer"),
            t("Request"),
            t("Status"),
            t("Date"),
          ]}
          rows={items.map((x) => [
            x.name,
            x.customer,
            x.requestId || "—",
            <span className={`sa-status ${x.status}`}>{t(x.status)}</span>,
            new Date(x.createdAt).toLocaleDateString(),
          ])}
        />
      ) : (
        <Table
          headers={[
            t("Reference"),
            t("Customer"),
            t("Method"),
            t("Direction"),
            t("Amount"),
            t("Date"),
          ]}
          rows={items.map((x) => [
            x.reference || `#${x.id}`,
            x.customer || "—",
            t(x.paymentMethod),
            t(x.direction),
            <strong>
              {x.currency} {Number(x.amount).toFixed(2)}
            </strong>,
            new Date(x.createdAt).toLocaleDateString(),
          ])}
        />
      )}
    </>
  );
}
function SettingsPage() {
  const { t } = useI18n();
  const [d, setD] = useState<any>(),
    [message, setMessage] = useState("");
  useEffect(() => {
    api("/api/admin/settings").then(setD);
  }, []);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setD(
      await api("/api/admin/settings", {
        method: "PUT",
        body: JSON.stringify(Object.fromEntries(new FormData(e.currentTarget))),
      }),
    );
    setMessage(t("Settings saved"));
  }
  if (!d) return <div className="sa-state">{t("Loading…")}</div>;
  return (
    <>
      <Heading
        title={t("Settings")}
        description={t("Update your company contact and workspace details.")}
      />
      <section className="settings-card">
        <form className="sa-form" onSubmit={submit}>
          <label>
            {t("Company name")}
            <input name="name" defaultValue={d.name} />
          </label>
          <label>
            {t("Email")}
            <input name="email" type="email" defaultValue={d.email || ""} />
          </label>
          <label>
            {t("Phone")}
            <input name="phone" defaultValue={d.phone || ""} />
          </label>
          <label>
            {t("Country code")}
            <input
              name="countryCode"
              maxLength={2}
              defaultValue={d.countryCode || ""}
            />
          </label>
          <label>
            {t("Address")}
            <textarea name="address" defaultValue={d.address || ""} />
          </label>
          {message && <p className="success-message">{message}</p>}
          <button className="sa-primary">{t("Save changes")}</button>
        </form>
      </section>
    </>
  );
}
function Heading({
  title,
  description,
  action,
  actionLabel,
}: {
  title: string;
  description: string;
  action?: () => void;
  actionLabel?: string;
}) {
  return (
    <div className="sa-heading">
      <div>
        <h1>{title}</h1>
        <p>{description}</p>
      </div>
      {action && (
        <button className="sa-primary" onClick={action}>
          <Plus /> {actionLabel}
        </button>
      )}
    </div>
  );
}
function Toolbar({
  search,
  setSearch,
  load,
}: {
  search: string;
  setSearch: (s: string) => void;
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
function Table({ headers, rows }: { headers: string[]; rows: any[][] }) {
  const { t } = useI18n();
  return (
    <div className="sa-table-card">
      <table>
        <thead>
          <tr>
            {headers.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (
                <td key={j}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <div className="sa-state">{t("No records found")}</div>}
    </div>
  );
}
function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: any;
}) {
  return (
    <div className="sa-modal-backdrop">
      <section className="sa-modal">
        <header>
          <h2>{title}</h2>
          <button onClick={close}>×</button>
        </header>
        {children}
      </section>
    </div>
  );
}
