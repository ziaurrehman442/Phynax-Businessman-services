import { useEffect, useState, type CSSProperties, type FormEvent } from "react";
import {
  Globe as Globe2, Server, Sparkles, PanelsTopLeft,
  FileText,
  FolderUp,
  Headphones,
  ChevronRight,
  CircleDollarSign,
  Download,
  ListChecks,
  MessageCircle,
  PackageSearch,
  Plus,
  Pencil,
  Search,
  ShieldCheck,
  Trash2,
  UploadCloud,
  UserRound,
  Video,
  WalletCards,
  X,
  PhoneOutgoing,
  MoreHorizontal,
  Save,
  UserRoundPlus,
  BookmarkPlus,
  ArrowLeft,
  Send,
  CheckCircle2,
} from "lucide-react";
import { api, type AuthResponse } from "../../api";
import { WebServices, type Order } from "../WebServices";
import { SearchSelect } from "../../components/SearchSelect";
import { ServiceExplorer } from "../../components/ServiceExplorer";
import {
  ProfileSettings,
  type Profile,
} from "../../components/profile/ProfileSettings";
import { CustomerSettingsPage, CustomerWalletPage } from "./CustomerAccountPages";

function WhatsAppIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" fill="currentColor">
      <path d="M13.601 2.326A7.85 7.85 0 0 0 8.011 0C3.657 0 .114 3.542.112 7.898c0 1.393.363 2.75 1.052 3.947L.046 15.926l4.176-1.096a7.9 7.9 0 0 0 3.788.965h.003c4.352 0 7.896-3.543 7.898-7.899a7.85 7.85 0 0 0-2.31-5.57m-5.588 12.1h-.002a6.54 6.54 0 0 1-3.342-.916l-.239-.142-2.478.65.661-2.416-.156-.248a6.54 6.54 0 0 1-1.007-3.556c.002-3.612 2.941-6.55 6.566-6.55a6.5 6.5 0 0 1 4.653 1.928 6.5 6.5 0 0 1 1.923 4.66c-.002 3.612-2.942 6.55-6.579 6.55m3.598-4.922c-.197-.099-1.166-.575-1.346-.641-.18-.066-.311-.099-.442.099s-.508.641-.623.773c-.115.131-.229.148-.426.05-.197-.1-.832-.307-1.584-.98a5.9 5.9 0 0 1-1.096-1.365c-.115-.198-.012-.305.086-.403.089-.088.197-.23.295-.344.099-.115.131-.198.197-.33.066-.131.033-.247-.016-.345-.05-.099-.443-1.068-.607-1.463-.16-.385-.323-.332-.443-.338l-.377-.007a.72.72 0 0 0-.525.247c-.18.198-.688.674-.688 1.645s.705 1.908.803 2.04c.099.131 1.387 2.118 3.36 2.97.469.202.835.323 1.12.413.471.15.9.129 1.239.078.378-.057 1.166-.476 1.33-.937.164-.46.164-.855.115-.937-.049-.082-.18-.131-.377-.23" />
    </svg>
  );
}

export function CustomerContent({
  user,
  page,
  navigate,
}: {
  user: AuthResponse["user"];
  page: string;
  navigate: (page: string) => void;
}) {
  if (page === "Dashboard")
    return <CustomerDashboardV2 user={user} navigate={navigate} />;
  if (page === "Our services") return <CustomerRequests navigate={navigate} />;
  if (page === "Request service")
    return <CustomerRequestFlow user={user} navigate={navigate} />;
  if (page === "My applications") return <CustomerApplications />;
  if (page === "Assigned agents") return <CustomerAgents navigate={navigate} />;
  if (page === "Documents") return <CustomerDocuments user={user} />;
  if (page === "Wallet") return <CustomerWalletPage />;
  if (page === "Family & staff") return <FamilyStaff />;
  if (page === "Settings") return <CustomerSettingsPage navigate={navigate} />;
  return <CustomerDashboardV2 user={user} navigate={navigate} />;
}

function FamilyStaff() {
  const [items, setItems] = useState<any[]>([]),
    [editing, setEditing] = useState<any | null | false>(false),
    [memberAvatar, setMemberAvatar] = useState<string | null>(null),
    [search, setSearch] = useState(""),
    [error, setError] = useState("");
  const load = () =>
    api<{ items: any[] }>("/api/customer/family-members")
      .then((r) => setItems(r.items))
      .catch((e) => setError(e.message));
  useEffect(() => {
    void load();
  }, []);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    try {
      await api(
        editing?.id
          ? `/api/customer/family-members/${editing.id}`
          : "/api/customer/family-members",
        {
          method: editing?.id ? "PUT" : "POST",
          body: JSON.stringify({
            ...data,
            avatarData: memberAvatar,
            dashboardAccess: data.dashboardAccess === "on",
          }),
        },
      );
      setEditing(false);
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function remove(id: number) {
    if (!window.confirm("Delete this family or staff member?")) return;
    await api(`/api/customer/family-members/${id}`, { method: "DELETE" });
    await load();
  }
  const open = (member: any | null) => {
    setMemberAvatar(member?.avatarData || null);
    setEditing(member);
    setError("");
  };
  if (editing !== false)
    return (
      <section className="figma-member-editor">
        <form onSubmit={submit}>
          <header>
            <UserRoundPlus />
            <h1>
              {editing ? "Edit Member Information" : "Member Information"}
            </h1>
          </header>
          {error && <p className="sa-error">{error}</p>}
          <div className="member-form-grid">
            <label>
              Full Name *
              <input
                name="fullName"
                required
                defaultValue={editing?.fullName || ""}
                placeholder="Enter full name"
              />
            </label>
            <label>
              Relationship/Role *
              <select
                name="relationshipRole"
                required
                defaultValue={editing?.relationshipRole || ""}
              >
                <option value="" disabled>
                  Select relationship/role
                </option>
                <option>Spouse</option>
                <option>Child</option>
                <option>Parent</option>
                <option>Sibling</option>
                <option>Staff</option>
                <option>Employee</option>
                <option>Business partner</option>
              </select>
            </label>
            <label>
              Date of Birth
              <input
                name="dateOfBirth"
                type="date"
                defaultValue={editing?.dateOfBirth?.slice?.(0, 10) || ""}
              />
            </label>
            <label>
              Gender
              <select name="gender" defaultValue={editing?.gender || ""}>
                <option value="">Select gender</option>
                <option>Male</option>
                <option>Female</option>
                <option>Other</option>
              </select>
            </label>
            <label>
              Nationality
              <input
                name="nationality"
                defaultValue={editing?.nationality || ""}
                placeholder="Enter nationality"
              />
            </label>
            <label>
              Contact Number
              <input
                name="phone"
                defaultValue={editing?.phone || ""}
                placeholder="+971 50 123 4567"
              />
            </label>
            <label>
              Emirates ID / Passport No
              <input
                name="identityNumber"
                defaultValue={editing?.identityNumber || ""}
                placeholder="Enter ID/Passport number"
              />
            </label>
            <label>
              Email Address (Optional)
              <input
                name="email"
                type="email"
                defaultValue={editing?.email || ""}
                placeholder="Enter email address"
              />
            </label>
            <div className="member-photo-upload">
              <h3>Profile Photo</h3>
              <div>
                {memberAvatar ? (
                  <img src={memberAvatar} alt="Member" />
                ) : (
                  <UserRoundPlus />
                )}
              </div>
              <p>Drag &amp; drop or click to upload</p>
              <small>JPEG, PNG or WebP · maximum 1 MB</small>
              <label>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (!file || file.size > 1024 * 1024)
                      return setError("Choose an image under 1 MB.");
                    const reader = new FileReader();
                    reader.onload = () =>
                      setMemberAvatar(String(reader.result));
                    reader.readAsDataURL(file);
                  }}
                />
                <span>{memberAvatar ? "Replace photo" : "Choose photo"}</span>
              </label>
            </div>
            <label className="member-access-card">
              <span>
                <strong>Account Access Settings</strong>
                <small>
                  Give this member login access to Customer Dashboard
                </small>
              </span>
              <input
                name="dashboardAccess"
                type="checkbox"
                defaultChecked={Boolean(editing?.dashboardAccess)}
              />
            </label>
          </div>
          <footer>
            <button type="button" onClick={() => setEditing(false)}>
              ← Cancel
            </button>
            <button className="save-member">
              <Save /> Save Member
            </button>
          </footer>
        </form>
      </section>
    );
  const filtered = items.filter((member) =>
    `${member.fullName} ${member.relationshipRole} ${member.email || ""} ${member.phone || ""}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
  return (
    <section className="family-staff-page">
      <div className="family-hero">
        <div>
          <h1>Family &amp; Staff Management</h1>
          <p>
            Manage the people whose services and documents belong to your
            account.
          </p>
          <button onClick={() => open(null)}>
            <Plus /> Add New Member
          </button>
        </div>
        <img src="/figma/family-hero-2.png" alt="Add family or staff member" />
      </div>
      <header className="family-list-title">
        <h2>Recently Added Members</h2>
        <label>
          <Search />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search members..."
          />
        </label>
      </header>
      {error && <p className="sa-error">{error}</p>}
      <div className="family-table">
        <div className="family-table-head">
          <span>Name</span>
          <span>Member</span>
          <span>Contact</span>
          <span>Services</span>
          <span>Access</span>
          <span>Actions</span>
        </div>
        {filtered.map((member) => (
          <article key={member.id}>
            <span className="family-person">
              <Avatar person={member} />
              <span>
                <strong>{member.fullName}</strong>
                <small>ID: FM{String(member.id).padStart(3, "0")}</small>
              </span>
            </span>
            <span>
              <em>{member.relationshipRole}</em>
            </span>
            <span className="family-contact">
              <strong>{member.phone || "No phone"}</strong>
              <small>{member.email || "No email"}</small>
            </span>
            <span>
              <b>0</b> services
            </span>
            <span>
              <em
                className={member.dashboardAccess ? "access-on" : "access-off"}
              >
                {member.dashboardAccess ? "Dashboard active" : "No dashboard"}
              </em>
            </span>
            <span className="family-actions">
              <button onClick={() => open(member)} title="Edit">
                <Pencil />
              </button>
              <button onClick={() => void remove(member.id)} title="Delete">
                <Trash2 />
              </button>
              <button onClick={() => open(member)} title="More">
                <MoreHorizontal />
              </button>
            </span>
          </article>
        ))}
        {!filtered.length && (
          <div className="empty-list">No family or staff members found.</div>
        )}
      </div>
    </section>
  );
}

function CustomerSettings({ navigate }: { navigate: (page: string) => void }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  useEffect(() => {
    api<Profile>("/api/profile").then(setProfile);
  }, []);
  if (!profile) return <div className="sa-state">Loading…</div>;
  return (
    <ProfileSettings
      profile={profile}
      onClose={() => navigate("Dashboard")}
      onSaved={(saved) => {
        setProfile(saved);
        navigate("Dashboard");
      }}
    />
  );
}

function CustomerDashboardV2({
  user,
  navigate,
}: {
  user: AuthResponse["user"];
  navigate: (page: string) => void;
}) {
  const [webOrders,setWebOrders]=useState<Order[]>([]);
  const activeWeb=webOrders.filter(item=>item.status==="active");
  const [overviewError,setOverviewError]=useState("");
  const [data, setData] = useState<any>({metrics:{activeRequests:0,totalRequests:0,completedRequests:0,expiringDocuments:0},agents:[],recent:[]}),
    [catalog, setCatalog] = useState<any[]>([]),
    [documents, setDocuments] = useState<any[]>([]),
    [members, setMembers] = useState<any[]>([]),
    [query, setQuery] = useState("");
  useEffect(() => {
    void Promise.allSettled([
      api("/api/customer/overview").then(setData),
      api<{ items: any[] }>("/api/customer/services/catalog").then((result) =>
        setCatalog(result.items),
      ),
      api<{ items: any[] }>("/api/customer/documents").then((result) =>
        setDocuments(result.items),
      ),
      api<{ items: any[] }>("/api/customer/family-members").then((result) =>
        setMembers(result.items),
      ),
    ]).then(responses=>{if(responses.some(response=>response.status==="rejected"))setOverviewError("Some account details could not be loaded.");});
  }, []);
  if (!data) return <div className="sa-state">Loading…</div>;
  const services = catalog
    .filter((service) =>
      `${service.name} ${service.description || ""}`
        .toLowerCase()
        .includes(query.toLowerCase()),
    )
    .slice(0, 6);
  const activeRequests = data.recent.filter(
    (request: any) => !["completed", "cancelled"].includes(request.status),
  );
  const expiring = documents
    .filter((document) => document.expiresAt)
    .sort(
      (a, b) =>
        new Date(a.expiresAt).getTime() - new Date(b.expiresAt).getTime(),
    )
    .slice(0, 3);
  return (
    <section className="client-home domain-home">
      <div className="client-layout">
        <main>
          <WebServices dashboard user={user} navigate={navigate} onOrders={setWebOrders}/>
          {overviewError&&<p role="status">{overviewError}</p>}
          <article className="client-hero">
            <div>
              <span>PHYNXA SERVICES</span>
              <h2>
                All Your Business Services
                <br />
                in One Place
              </h2>
              <p>Domains, Hosting, AI Website Builder<br/>and more — powered by UpMind and Phynxa AI.</p>
              <div>
                <button onClick={() => navigate("Request service")}>
                  <Plus /> Request New Service
                </button>
                <button onClick={() => navigate("Meetings")}>
                  <Video /> Book Video Call
                </button>
                <button onClick={() => navigate("Documents")}>
                  <UploadCloud /> Upload Documents
                </button>
              </div>
            </div>
            <img
              className="client-hero-person"
              src="/figma/client-hero-agent-raw.png"
              alt="Phynxa customer support agent"
            />
          </article>
          <label className="client-service-search">
            <Search />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search your company services…"
            />
            <button onClick={() => navigate("Our services")}>
              <Search /> Search now
            </button>
          </label>
          <div className="domain-tiles">
            <button onClick={()=>navigate("Domains & hosting")}><Globe2/><span><strong>Domains &amp; Hosting <small>UpMind</small></strong><p>Register domains, get reliable hosting and manage your online presence.</p></span><Server className="tile-art"/><ChevronRight className="tile-arrow"/></button>
            <button onClick={()=>navigate("Build Your Website")}><Sparkles/><span><strong>Build Your Website with AI <small>AI</small></strong><p>Describe your business and let AI create a stunning website for you.</p></span><PanelsTopLeft className="tile-art"/><ChevronRight className="tile-arrow"/></button>
          </div>
          <div className="client-stats">
            <button onClick={() => navigate("Our services")}>
              <PackageSearch />
              <span>
                <strong>{data.metrics.activeRequests+activeWeb.length}</strong>Active services
              </span>
            </button>
            <button onClick={() => navigate("Our services")}>
              <FileText />
              <span>
                <strong>
                  {data.metrics.totalRequests - data.metrics.completedRequests}
                </strong>
                Pending requests
              </span>
            </button>
            <button onClick={() => navigate("Documents")}>
              <ShieldCheck />
              <span>
                <strong>{data.metrics.expiringDocuments}</strong>Expiring soon
              </span>
            </button>
          </div>
          <div className="client-section-title">
            <div>
              <h2>Our services</h2>
              <p>Services available from your Phynxa company</p>
            </div>
            <button onClick={() => navigate("Our services")}>View all</button>
          </div>
          <div className="client-service-grid">
            {services.map((service, index) => {
              return (
                <article
                  key={service.id}
                  style={{ "--service-index": index } as CSSProperties}
                >
                  <div className="service-art">
                    {service.imageData ? (
                      <img src={service.imageData} alt="" />
                    ) : (
                      <PackageSearch />
                    )}
                  </div>
                  <div>
                    <h3>{service.name}</h3>
                    <p>
                      {service.description ||
                        "Professional support from your assigned service team."}
                    </p>
                    <footer>
                      <button onClick={() => navigate("Our services")}>
                        Request service
                      </button>
                    </footer>
                  </div>
                </article>
              );
            })}
            {!services.length && (
              <div className="empty-list">No matching services.</div>
            )}
          </div>
        </main>
        <aside className="client-rail">
          <section>
            <header>
              <h3>My assigned agents</h3>
              <button onClick={() => navigate("Assigned agents")}>
                View all
              </button>
            </header>
            {data.agents.slice(0, 3).map((agent: any) => (
              <article className="rail-agent" key={agent.id}>
                <Avatar person={agent} />
                <div>
                  <strong>{agent.fullName}</strong>
                  <small>Service agent</small>
                </div>
                <button onClick={() => navigate("Messages")}>
                  <MessageCircle /> Contact
                </button>
              </article>
            ))}
            {!data.agents.length && (
              <p className="rail-empty">
                Agents appear after your first request.
              </p>
            )}
          </section>
          <section>
            <header>
              <h3>Staff members</h3>
              <button onClick={() => navigate("Family & staff")}>
                View all
              </button>
            </header>
            {members.slice(0, 3).map((member: any) => (
              <article className="rail-member" key={member.id}>
                <Avatar
                  person={{
                    fullName: member.fullName,
                    avatarData: member.avatarData,
                  }}
                />
                <div>
                  <strong>{member.fullName}</strong>
                  <small>{member.relationshipRole || "Family member"}</small>
                </div>
                <span className={member.dashboardAccess ? "active" : "pending"}>
                  {member.dashboardAccess ? "Active" : "Pending"}
                </span>
              </article>
            ))}
            {!members.length && (
              <button
                className="rail-add-member"
                onClick={() => navigate("Family & staff")}
              >
                <UserRound /> Add family or staff
              </button>
            )}
          </section>
          <section>
            <header>
              <h3>My active services</h3>
              <button onClick={() => navigate(activeWeb.length?"Domains & hosting":"My applications")}>
                View all
              </button>
            </header>
            {activeWeb.slice(0,4).map(item=><button className="rail-web" key={item.uuid} onClick={()=>navigate("Domains & hosting")}>{item.kind==="domain"?<Globe2/>:<Server/>}<span><b>{item.kind==="domain"?item.domain:item.label}</b><small>{item.kind==="hosting"?item.domain:"Domain registration"}</small></span><em>Active</em></button>)}
            {activeRequests.slice(0, 4).map((request: any, index: number) => (
              <article className="rail-progress" key={request.id}>
                <div>
                  <strong>{request.subService || request.service}</strong>
                  <span>{request.status.replace("_", " ")}</span>
                </div>
                <div>
                  <i style={{ width: `${Math.min(90, 35 + index * 17)}%` }} />
                </div>
              </article>
            ))}
            {!activeWeb.length && !activeRequests.length && (
              <p className="rail-empty">No active applications.</p>
            )}
          </section>
          <section>
            <header>
              <h3>Documents expiring</h3>
              <button onClick={() => navigate("Documents")}>View all</button>
            </header>
            {expiring.map((document: any) => (
              <article className="rail-document" key={document.id}>
                <FileText />
                <div>
                  <strong>{document.name}</strong>
                  <small>
                    {new Date(document.expiresAt).toLocaleDateString()}
                  </small>
                </div>
                <span
                  className={
                    new Date(document.expiresAt).getTime() < Date.now()
                      ? "expired"
                      : "expiring"
                  }
                >
                  {new Date(document.expiresAt).getTime() < Date.now()
                    ? "Expired"
                    : "Expiring"}
                </span>
              </article>
            ))}
            {!expiring.length && (
              <p className="rail-empty">No expiring documents.</p>
            )}
          </section>
        </aside>
      </div>
    </section>
  );
}

function CustomerDashboard({
  user,
  navigate,
}: {
  user: AuthResponse["user"];
  navigate: (p: string) => void;
}) {
  const [data, setData] = useState<any>();
  useEffect(() => {
    api("/api/customer/overview").then(setData);
  }, []);
  if (!data) return <div className="sa-state">Loading…</div>;
  const cards = [
    [PackageSearch, "Active services", data.metrics.activeRequests],
    [Headphones, "Assigned agents", data.metrics.assignedAgents],
    [FileText, "Documents", data.metrics.documents],
    [
      WalletCards,
      "Wallet balance",
      `AED ${data.metrics.walletBalance.toLocaleString()}`,
    ],
  ] as const;
  return (
    <>
      <section className="dash-heading">
        <div>
          <p>Your service workspace</p>
          <h1>Good day, {user.fullName.split(" ")[0]}</h1>
          <span>
            Track requests, agents, documents and meetings in one place.
          </span>
        </div>
        <button
          className="primary-action"
          onClick={() => navigate("Request service")}
        >
          <Plus /> Request service
        </button>
      </section>
      <section className="metric-grid">
        {cards.map(([Icon, label, value]) => (
          <article className="metric-card" key={label}>
            <div>
              <p>{label}</p>
              <strong>{value}</strong>
              <span>Live account data</span>
            </div>
            <i>
              <Icon />
            </i>
          </article>
        ))}
      </section>
      <section className="dashboard-grid">
        <article className="chart-card">
          <div className="card-heading">
            <div>
              <h2>Recent requests</h2>
              <p>Your latest service activity</p>
            </div>
          </div>
          <div className="sa-table-wrap">
            <table className="sa-table">
              <thead>
                <tr>
                  <th>Service</th>
                  <th>Agent</th>
                  <th>Status</th>
                  <th>Updated</th>
                </tr>
              </thead>
              <tbody>
                {data.recent.map((r: any) => (
                  <tr key={r.id}>
                    <td>
                      {r.service}
                      <small>{r.subService}</small>
                    </td>
                    <td>{r.agent || "Assigning…"}</td>
                    <td>
                      <span className="status active">{r.status}</span>
                    </td>
                    <td>{new Date(r.updatedAt).toLocaleDateString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </article>
        <article className="side-card">
          <div className="card-heading">
            <div>
              <h2>Your agents</h2>
              <p>People handling your services</p>
            </div>
          </div>
          <div className="side-list">
            {data.agents.map((a: any) => (
              <div key={a.id}>
                <Avatar person={a} />
                <p>
                  {a.fullName}
                  <small>{a.email}</small>
                </p>
              </div>
            ))}
          </div>
        </article>
      </section>
    </>
  );
}

type RequestAttachment = {
  fieldId: number;
  label: string;
  file: File;
  data: string;
};

function CustomerRequestFlow({
  user,
  navigate,
}: {
  user: AuthResponse["user"];
  navigate: (page: string) => void;
}) {
  const [catalog, setCatalog] = useState<any[]>([]);
  const [members, setMembers] = useState<any[]>([]);
  const [documents, setDocuments] = useState<any[]>([]);
  const [profile, setProfile] = useState<any>(null);
  const [memberId, setMemberId] = useState("self");
  const [serviceId, setServiceId] = useState("");
  const [subServiceId, setSubServiceId] = useState("");
  const [attachments, setAttachments] = useState<RequestAttachment[]>([]);
  const [fieldValues, setFieldValues] = useState<Record<string, string>>({});
  const [expiryValues, setExpiryValues] = useState<Record<string, string>>({});
  const [stage, setStage] = useState<"edit" | "review" | "submitted">("edit");
  const [requestId, setRequestId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    void Promise.all([
      api<{ items: any[] }>("/api/customer/services/catalog"),
      api<{ items: any[] }>("/api/customer/family-members"),
      api<any>("/api/profile"),
      api<{ items: any[] }>("/api/customer/documents"),
    ])
      .then(([services, family, currentProfile, customerDocuments]) => {
        setCatalog(services.items);
        setMembers(family.items);
        setProfile(currentProfile);
        setDocuments(customerDocuments.items);
        const preferred = sessionStorage.getItem("phynxaRequestService");
        if (preferred) {
          try {
            const selection = JSON.parse(preferred);
            setServiceId(String(selection.serviceId || ""));
            setSubServiceId(String(selection.subServiceId || ""));
          } finally {
            sessionStorage.removeItem("phynxaRequestService");
          }
        }
      })
      .catch((reason) => setError((reason as Error).message));
  }, []);

  const selectedService = catalog.find(
    (service) => String(service.id) === serviceId,
  );
  const subServices = selectedService?.subServices || [];
  const selectedSub = subServices.find(
    (sub: any) => String(sub.id) === subServiceId,
  );
  const selectedMember =
    memberId === "self"
      ? { fullName: user.fullName, phone: profile?.phone || "Not provided" }
      : members.find((member) => String(member.id) === memberId);
  const requestFields = selectedSub?.requestFields || [];
  const selectedMemberDocumentId =
    memberId === "self" ? null : Number(memberId);
  const existingDocument = (field: any) =>
    documents.find(
      (document) =>
        Number(document.documentTypeId) === Number(field.documentTypeId) &&
        (document.memberId == null
          ? selectedMemberDocumentId == null
          : Number(document.memberId) === selectedMemberDocumentId),
    );

  async function addAttachment(field: any, file?: File) {
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) {
      setError("Choose a file under 8 MB.");
      return;
    }
    const data = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error("Unable to read this file."));
      reader.readAsDataURL(file);
    });
    setAttachments((current) => [
      ...current.filter((attachment) => attachment.fieldId !== field.id),
      { fieldId: field.id, label: field.label, file, data },
    ]);
    setError("");
  }

  async function submitRequest() {
    if (!selectedService || !selectedSub) return;
    setBusy(true);
    setError("");
    try {
      const resolvedDocumentIds: Record<string, number> = {};
      for (const field of requestFields.filter(
        (item: any) => item.fieldType === "document",
      )) {
        const attachment = attachments.find(
          (item) => item.fieldId === field.id,
        );
        const existing = existingDocument(field);
        if (attachment && existing) {
          await api(`/api/customer/documents/${existing.id}/file`, {
            method: "PUT",
            body: JSON.stringify({
              originalName: attachment.file.name,
              mimeType: attachment.file.type,
              fileData: attachment.data,
              expiresAt:
                expiryValues[String(field.id)] ||
                existing.expiresAt?.slice(0, 10) ||
                null,
            }),
          });
          resolvedDocumentIds[String(field.id)] = existing.id;
        } else if (attachment && field.documentTypeId) {
          const createdDocument = await api<{ id: number }>(
            "/api/customer/documents",
            {
              method: "POST",
              body: JSON.stringify({
                documentTypeId: Number(field.documentTypeId),
                memberId: memberId === "self" ? null : Number(memberId),
                name: field.label,
                originalName: attachment.file.name,
                mimeType: attachment.file.type,
                fileData: attachment.data,
                expiresAt: expiryValues[String(field.id)] || null,
              }),
            },
          );
          resolvedDocumentIds[String(field.id)] = createdDocument.id;
        } else if (existing)
          resolvedDocumentIds[String(field.id)] = existing.id;
      }
      const created = await api<{ id: number }>("/api/customer/requests", {
        method: "POST",
        body: JSON.stringify({
          serviceId: Number(selectedService.id),
          subServiceId: Number(selectedSub.id),
          memberId: memberId === "self" ? null : Number(memberId),
          notes: attachments.length
            ? `Supporting documents selected: ${attachments.map((item) => item.file.name).join(", ")}`
            : "",
          fieldValues: requestFields.flatMap((field: any) => {
            const value = fieldValues[String(field.id)] || "";
            const documentId = resolvedDocumentIds[String(field.id)] || null;
            return value || documentId
              ? [{ fieldId: field.id, value, documentId }]
              : [];
          }),
        }),
      });
      setRequestId(created.id);
      setStage("submitted");
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const reviewFields = [
    ["Full Name", selectedMember?.fullName || "—"],
    ["Contact Number", selectedMember?.phone || "Not provided"],
    [
      "Beneficiary",
      memberId === "self"
        ? "Myself"
        : selectedMember?.relationshipRole || "Family member",
    ],
    ["Workflow Steps", `${selectedSub?.steps?.length || 0} steps`],
  ];

  return (
    <section className="figma-request-page">
      <header className="figma-request-title">
        <BookmarkPlus />
        <h1>Request New Service</h1>
      </header>
      {error && <p className="sa-error">{error}</p>}
      {stage === "edit" ? (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setStage("review");
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
        >
          <div className="figma-request-fields">
            <label>
              Member Name
              <select
                value={memberId}
                onChange={(event) => {
                  setMemberId(event.target.value);
                  setAttachments([]);
                  setExpiryValues({});
                }}
              >
                <option value="self">{user.fullName}</option>
                {members.map((member) => (
                  <option key={member.id} value={member.id}>
                    {member.fullName}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Contact Number
              <input value={selectedMember?.phone || "Not provided"} readOnly />
            </label>
            <label>
              Services
              <select
                required
                value={serviceId}
                onChange={(event) => {
                  setServiceId(event.target.value);
                  setSubServiceId("");
                  setFieldValues({});
                  setAttachments([]);
                  setExpiryValues({});
                }}
              >
                <option value="">Select service...</option>
                {catalog.map((service) => (
                  <option key={service.id} value={service.id}>
                    {service.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Sub Service
              <select
                required
                value={subServiceId}
                disabled={!serviceId}
                onChange={(event) => {
                  setSubServiceId(event.target.value);
                  setFieldValues({});
                  setAttachments([]);
                  setExpiryValues({});
                }}
              >
                <option value="">Select sub service...</option>
                {subServices.map((sub: any) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="figma-request-dynamic-fields">
            {requestFields
              .filter((field: any) => field.fieldType !== "document")
              .map((field: any) => (
                <label
                  key={field.id}
                  className={
                    field.fieldType === "checkbox" ? "dynamic-checkbox" : ""
                  }
                >
                  {field.fieldType === "checkbox" ? (
                    <>
                      <input
                        type="checkbox"
                        checked={fieldValues[String(field.id)] === "true"}
                        onChange={(event) =>
                          setFieldValues((values) => ({
                            ...values,
                            [field.id]: String(event.target.checked),
                          }))
                        }
                      />
                      <span>{field.label}</span>
                    </>
                  ) : (
                    <>
                      <span>{field.label}</span>
                      {field.fieldType === "select" ? (
                        <select
                          value={fieldValues[String(field.id)] || ""}
                          onChange={(event) =>
                            setFieldValues((values) => ({
                              ...values,
                              [field.id]: event.target.value,
                            }))
                          }
                        >
                          <option value="">Select...</option>
                          {(field.options || []).map((option: string) => (
                            <option key={option}>{option}</option>
                          ))}
                        </select>
                      ) : (
                        <input
                          value={fieldValues[String(field.id)] || ""}
                          placeholder={field.placeholder || ""}
                          onChange={(event) =>
                            setFieldValues((values) => ({
                              ...values,
                              [field.id]: event.target.value,
                            }))
                          }
                        />
                      )}
                    </>
                  )}
                </label>
              ))}
          </div>
          <div className="figma-request-documents">
            {requestFields
              .filter((field: any) => field.fieldType === "document")
              .map((field: any) => {
                const attachment = attachments.find(
                    (item) => item.fieldId === field.id,
                  ),
                  existing = existingDocument(field);
                return (
                  <label className="figma-request-drop" key={field.id}>
                    <span>
                      {field.label} <small>Optional</small>
                    </span>
                    <div>
                      <FolderUp />
                      <strong>
                        {existing
                          ? "Document already attached — click to replace"
                          : "Drag & drop or click to upload"}
                      </strong>
                      <small>
                        {existing
                          ? existing.originalName
                          : "Images and PDF files supported"}
                      </small>
                      <input
                        type="file"
                        accept={
                          field.acceptedMimeTypes || "image/*,application/pdf"
                        }
                        onChange={(event) =>
                          void addAttachment(field, event.target.files?.[0])
                        }
                      />
                      {(attachment || existing) && (
                        <article>
                          <FileText />
                          <span>
                            <b>
                              {attachment?.file.name || existing.originalName}
                            </b>
                            <small>
                              {attachment
                                ? `${(attachment.file.size / 1048576).toFixed(1)} MB · replacement`
                                : "Existing document"}
                            </small>
                          </span>
                          {attachment && (
                            <button
                              type="button"
                              aria-label={`Remove replacement for ${field.label}`}
                              onClick={(event) => {
                                event.preventDefault();
                                setAttachments((current) =>
                                  current.filter(
                                    (item) => item.fieldId !== field.id,
                                  ),
                                );
                              }}
                            >
                              <Trash2 />
                            </button>
                          )}
                        </article>
                      )}
                    </div>
                    {field.requiresExpiry && (
                      <input
                        className="request-expiry-field"
                        type="date"
                        aria-label={`${field.label} expiry date`}
                        value={
                          expiryValues[String(field.id)] ||
                          existing?.expiresAt?.slice(0, 10) ||
                          ""
                        }
                        onChange={(event) =>
                          setExpiryValues((values) => ({
                            ...values,
                            [field.id]: event.target.value,
                          }))
                        }
                      />
                    )}
                  </label>
                );
              })}
          </div>
          <footer className="figma-request-actions">
            <button type="button" onClick={() => navigate("Dashboard")}>
              <ArrowLeft /> Cancel
            </button>
            <button className="primary" disabled={!serviceId || !subServiceId}>
              Review &amp; Submit
            </button>
          </footer>
        </form>
      ) : (
        <div className="figma-request-review">
          {stage === "submitted" && (
            <div className="request-submitted-banner">
              <CheckCircle2 />
              <span>
                <strong>Request submitted successfully</strong>
                <small>
                  Application #{requestId} is now being reviewed and can no
                  longer be edited.
                </small>
              </span>
            </div>
          )}
          <article className="figma-request-service">
            <i>
              <FileText />
            </i>
            <span>
              <strong>{selectedService?.name}</strong>
              <b>{selectedSub?.name}</b>
              <small>{selectedSub?.steps?.length || 0} workflow steps</small>
            </span>
          </article>
          <div className="figma-review-grid">
            {reviewFields.map(([label, value]) => (
              <article key={label}>
                <small>{label}</small>
                <strong>{value}</strong>
              </article>
            ))}
          </div>
          {requestFields.some(
            (field: any) =>
              (field.fieldType === "document" &&
                (attachments.some((item) => item.fieldId === field.id) ||
                  existingDocument(field))) ||
              (field.fieldType !== "document" && fieldValues[String(field.id)]),
          ) && (
            <div className="figma-review-files">
              {requestFields.flatMap((field: any) => {
                const attachment = attachments.find(
                    (item) => item.fieldId === field.id,
                  ),
                  existing = existingDocument(field),
                  value = fieldValues[String(field.id)];
                if (field.fieldType === "document" && (attachment || existing))
                  return [
                    <article key={field.id}>
                      {attachment?.file.type.startsWith("image/") ? (
                        <img src={attachment.data} alt="" />
                      ) : (
                        <FileText />
                      )}
                      <span>
                        <strong>
                          {attachment?.file.name || existing.originalName}
                        </strong>
                        <small>
                          {field.label}
                          {attachment
                            ? " · replacement"
                            : " · existing document"}
                        </small>
                      </span>
                      <CheckCircle2 />
                    </article>,
                  ];
                if (field.fieldType !== "document" && value)
                  return [
                    <article key={field.id}>
                      <FileText />
                      <span>
                        <strong>{field.label}</strong>
                        <small>{value === "true" ? "Yes" : value}</small>
                      </span>
                      <CheckCircle2 />
                    </article>,
                  ];
                return [];
              })}
            </div>
          )}
          <footer className="figma-request-actions">
            {stage === "review" ? (
              <>
                <button type="button" onClick={() => setStage("edit")}>
                  <ArrowLeft /> Back
                </button>
                <button
                  type="button"
                  className="primary"
                  disabled={busy}
                  onClick={() => void submitRequest()}
                >
                  <Send /> {busy ? "Submitting…" : "Submit Request"}
                </button>
              </>
            ) : (
              <>
                <button type="button" onClick={() => navigate("Dashboard")}>
                  <ArrowLeft /> Dashboard
                </button>
                <button
                  type="button"
                  className="primary"
                  onClick={() => navigate("My applications")}
                >
                  View My Applications
                </button>
              </>
            )}
          </footer>
        </div>
      )}
    </section>
  );
}

function CustomerRequests({ navigate }: { navigate: (page: string) => void }) {
  const [items, setItems] = useState<any[]>([]),
    [catalog, setCatalog] = useState<any[]>([]),
    [members, setMembers] = useState<any[]>([]),
    [browsingService, setBrowsingService] = useState<any | null>(null),
    [show, setShow] = useState(false),
    [error, setError] = useState(""),
    [subServiceId, setSubServiceId] = useState(""),
    [wizardStep, setWizardStep] = useState(1),
    [requestNotes, setRequestNotes] = useState(""),
    [memberId, setMemberId] = useState("self"),
    [documentFile, setDocumentFile] = useState<{
      name: string;
      mime: string;
      data: string;
    } | null>(null),
    [expandedRequest, setExpandedRequest] = useState<number | null>(null);
  const load = () =>
    Promise.all([
      api<{ items: any[] }>("/api/customer/requests").then((r) =>
        setItems(r.items),
      ),
      api<{ items: any[] }>("/api/customer/services/catalog").then((r) =>
        setCatalog(r.items),
      ),
      api<{ items: any[] }>("/api/customer/family-members").then((r) =>
        setMembers(r.items),
      ),
    ]).catch((e) => setError(e.message));
  useEffect(() => {
    void load();
  }, []);
  async function create(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    try {
      const created = await api<{ id: number }>("/api/customer/requests", {
        method: "POST",
        body: JSON.stringify({
          serviceId: Number(f.get("serviceId")),
          subServiceId: Number(f.get("subServiceId")),
          memberId: memberId === "self" ? null : Number(memberId),
          notes: f.get("notes"),
        }),
      });
      if (documentFile)
        await api("/api/customer/documents", {
          method: "POST",
          body: JSON.stringify({
            requestId: created.id,
            name: "Application document",
            originalName: documentFile.name,
            mimeType: documentFile.mime,
            fileData: documentFile.data,
            expiresAt: null,
          }),
        });
      setShow(false);
      setWizardStep(1);
      setDocumentFile(null);
      await load();
    } catch (x) {
      setError((x as Error).message);
    }
  }
  const subOptions = catalog.flatMap((s) =>
    s.subServices.map((sub: any) => ({
      value: String(sub.id),
      label: `${s.name} — ${sub.name}`,
      serviceId: s.id,
    })),
  );
  const selectedOption = subOptions.find(
    (option) => String(option.value) === subServiceId,
  );
  const selectedService = catalog.find(
    (service) => service.id === selectedOption?.serviceId,
  );
  const selectedSub = selectedService?.subServices.find(
    (sub: any) => String(sub.id) === subServiceId,
  );
  const selectedTotal =
    selectedSub?.steps.reduce(
      (sum: number, step: any) => sum + Number(step.totalPrice || 0),
      0,
    ) || 0;
  async function chooseDocument(file?: File) {
    if (!file) return;
    if (
      !["application/pdf", "image/jpeg", "image/png", "image/webp"].includes(
        file.type,
      ) ||
      file.size > 8 * 1024 * 1024
    ) {
      setError("Choose a PDF, JPEG, PNG or WebP document under 8 MB.");
      return;
    }
    const data = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error("Unable to read document."));
      reader.readAsDataURL(file);
    });
    setDocumentFile({ name: file.name, mime: file.type, data });
  }
  return (
    <section>
      {!show && (
        <ServiceExplorer
          services={catalog}
          selected={browsingService}
          onSelect={setBrowsingService}
          onAction={(service, sub) => {
            sessionStorage.setItem(
              "phynxaRequestService",
              JSON.stringify({ serviceId: service.id, subServiceId: sub.id }),
            );
            navigate("Request service");
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
        />
      )}
      {false && (
        <>
          <header className="section-title">
            <div>
              <h1>Our services</h1>
              <p>Request and track services assigned to eligible agents.</p>
            </div>
            <button className="primary-action" onClick={() => setShow(!show)}>
              <Plus /> Request service
            </button>
          </header>
          <div className="customer-service-catalog">
            {catalog.map((service) => (
              <article key={service.id}>
                <header>
                  <div className="catalog-service-image">
                    {service.imageData ? (
                      <img src={service.imageData} alt="" />
                    ) : (
                      <PackageSearch />
                    )}
                  </div>
                  <div>
                    <h2>{service.name}</h2>
                    <p>{service.description || "Company service"}</p>
                  </div>
                </header>
                <div>
                  {service.subServices.map((sub: any) => {
                    const total = sub.steps.reduce(
                      (sum: number, step: any) =>
                        sum + Number(step.totalPrice || 0),
                      0,
                    );
                    return (
                      <section key={sub.id}>
                        <div className="sub-service-heading">
                          <div className="catalog-sub-image">
                            {sub.imageData ? (
                              <img src={sub.imageData} alt="" />
                            ) : (
                              <PackageSearch />
                            )}
                          </div>
                          <div>
                            <strong>{sub.name}</strong>
                            <small>
                              {sub.description ||
                                `${sub.steps.length} workflow steps`}
                            </small>
                          </div>
                          <b>
                            {sub.steps[0]?.currency || "AED"} {total.toFixed(2)}
                          </b>
                        </div>
                        <div className="customer-step-list">
                          {sub.steps.map((step: any, index: number) => (
                            <div key={step.id}>
                              <span>
                                {index + 1}. {step.name}
                              </span>
                              <small>
                                Government {step.governmentFee} + Company{" "}
                                {step.companyFee} + VAT {step.vat}
                              </small>
                              <strong>
                                {step.currency}{" "}
                                {Number(step.totalPrice).toFixed(2)}
                              </strong>
                            </div>
                          ))}
                        </div>
                        <button
                          className="table-action"
                          onClick={() => {
                            setSubServiceId(String(sub.id));
                            setShow(true);
                            window.scrollTo({ top: 0, behavior: "smooth" });
                          }}
                        >
                          <Plus /> Request this service
                        </button>
                      </section>
                    );
                  })}
                </div>
              </article>
            ))}
          </div>
        </>
      )}
      {error && <p className="sa-error">{error}</p>}
      {show && (
        <form className="request-wizard" onSubmit={create}>
          <header>
            <div>
              <span>New service request</span>
              <h2>
                {wizardStep === 1
                  ? "Select your service"
                  : wizardStep === 2
                    ? "Application documents"
                    : "Review and submit"}
              </h2>
            </div>
            <button type="button" onClick={() => setShow(false)}>
              ×
            </button>
          </header>
          <div className="wizard-progress">
            {[1, 2, 3].map((step) => (
              <div className={wizardStep >= step ? "active" : ""} key={step}>
                <i>{step}</i>
                <span>
                  {step === 1 ? "Service" : step === 2 ? "Documents" : "Review"}
                </span>
              </div>
            ))}
          </div>
          <input
            type="hidden"
            name="serviceId"
            value={selectedOption?.serviceId || ""}
          />
          <input type="hidden" name="subServiceId" value={subServiceId} />
          <input type="hidden" name="notes" value={requestNotes} />
          {wizardStep === 1 && (
            <div className="wizard-panel">
              <label>
                Service and sub-service
                <SearchSelect
                  value={subServiceId}
                  onChange={setSubServiceId}
                  options={subOptions}
                  placeholder="Search services…"
                  required
                />
              </label>
              {selectedSub && (
                <article className="wizard-selection">
                  <PackageSearch />
                  <div>
                    <strong>{selectedService.name}</strong>
                    <span>
                      {selectedSub.name} · {selectedSub.steps.length} steps
                    </span>
                  </div>
                  <b>
                    {selectedSub.steps[0]?.currency || "AED"}{" "}
                    {selectedTotal.toFixed(2)}
                  </b>
                </article>
              )}
              <label>
                Who is this service for?
                <SearchSelect
                  value={memberId}
                  onChange={setMemberId}
                  options={[
                    {
                      value: "self",
                      label: "Myself",
                      description: "Use my account profile",
                    },
                    ...members.map((member) => ({
                      value: String(member.id),
                      label: member.fullName,
                      description: member.relationshipRole,
                    })),
                  ]}
                />
              </label>
              <label>
                Notes for your service team
                <textarea
                  value={requestNotes}
                  onChange={(event) => setRequestNotes(event.target.value)}
                  rows={4}
                  placeholder="Tell us anything important about this request…"
                />
              </label>
            </div>
          )}
          {wizardStep === 2 && (
            <div className="wizard-panel">
              <div className="document-drop">
                <FileText />
                <h3>Upload supporting documents</h3>
                <p>PDF, JPEG, PNG or WebP · maximum 8 MB</p>
                <label>
                  <input
                    type="file"
                    accept="application/pdf,image/jpeg,image/png,image/webp"
                    onChange={(event) =>
                      void chooseDocument(event.target.files?.[0])
                    }
                  />
                  {documentFile ? "Replace document" : "Choose document"}
                </label>
                {documentFile && <strong>{documentFile.name}</strong>}
              </div>
              <p className="wizard-help">
                You may continue without a document and add it later from
                Documents.
              </p>
            </div>
          )}
          {wizardStep === 3 && (
            <div className="wizard-panel">
              <article className="review-card">
                <h3>Request summary</h3>
                <dl>
                  <div>
                    <dt>Main service</dt>
                    <dd>{selectedService?.name}</dd>
                  </div>
                  <div>
                    <dt>Sub-service</dt>
                    <dd>{selectedSub?.name}</dd>
                  </div>
                  <div>
                    <dt>Beneficiary</dt>
                    <dd>
                      {memberId === "self"
                        ? "Myself"
                        : members.find(
                            (member) => String(member.id) === memberId,
                          )?.fullName}
                    </dd>
                  </div>
                  <div>
                    <dt>Workflow</dt>
                    <dd>{selectedSub?.steps.length} steps</dd>
                  </div>
                  <div>
                    <dt>Document</dt>
                    <dd>{documentFile?.name || "Add later"}</dd>
                  </div>
                  <div>
                    <dt>Total quotation</dt>
                    <dd>
                      {selectedSub?.steps[0]?.currency || "AED"}{" "}
                      {selectedTotal.toFixed(2)}
                    </dd>
                  </div>
                </dl>
              </article>
              <div className="review-steps">
                {selectedSub?.steps.map((step: any, index: number) => (
                  <div key={step.id}>
                    <i>{index + 1}</i>
                    <span>{step.name}</span>
                    <strong>
                      {step.currency} {Number(step.totalPrice).toFixed(2)}
                    </strong>
                  </div>
                ))}
              </div>
            </div>
          )}
          <footer>
            <button
              type="button"
              onClick={() =>
                wizardStep === 1
                  ? setShow(false)
                  : setWizardStep((step) => step - 1)
              }
            >
              {wizardStep === 1 ? "Cancel" : "Back"}
            </button>
            {wizardStep < 3 ? (
              <button
                type="button"
                className="sa-primary"
                disabled={wizardStep === 1 && !subServiceId}
                onClick={() => setWizardStep((step) => step + 1)}
              >
                Continue
              </button>
            ) : (
              <button className="sa-primary">Submit request</button>
            )}
          </footer>
        </form>
      )}
      {false && (
        <div className="customer-request-list">
          <h2>My applications</h2>
          {items.map((request) => (
            <article key={request.id}>
              <button
                className="request-summary"
                onClick={() =>
                  setExpandedRequest(
                    expandedRequest === request.id ? null : request.id,
                  )
                }
              >
                <span>
                  <strong>{request.service}</strong>
                  <small>
                    {request.subService} · {request.agent || "Assigning…"}
                  </small>
                </span>
                <span>
                  <b>
                    {request.currency} {Number(request.quotedTotal).toFixed(2)}
                  </b>
                  <small>{request.status}</small>
                </span>
              </button>
              {expandedRequest === request.id && (
                <div className="request-step-details">
                  {request.steps.map((step: any, index: number) => (
                    <div key={step.id}>
                      <span>{index + 1}</span>
                      <p>
                        <strong>{step.name}</strong>
                        <small>{step.status}</small>
                      </p>
                      <p>
                        <small>
                          Government {step.governmentFee} · Company{" "}
                          {step.companyFee} · VAT {step.vat}
                        </small>
                        <strong>
                          {step.currency} {Number(step.totalPrice).toFixed(2)}
                        </strong>
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </article>
          ))}
          {!items.length && (
            <div className="empty-list">No applications yet.</div>
          )}
        </div>
      )}
    </section>
  );
}

function CustomerApplications() {
  const [items, setItems] = useState<any[]>([]);
  const [selected, setSelected] = useState<any | null>(null);
  const [tab, setTab] = useState<"steps" | "charges" | "details">("steps");
  const [error, setError] = useState("");
  useEffect(() => {
    api<{ items: any[] }>("/api/customer/requests")
      .then((r) => setItems(r.items))
      .catch((e) => setError(e.message));
  }, []);
  const statusClass = (value: string) =>
    String(value).toLowerCase().replaceAll("_", "-");
  return (
    <section className="customer-applications-page">
      <header className="section-title">
        <div>
          <h1>My applications</h1>
          <p>Track request status, workflow steps and deducted charges.</p>
        </div>
      </header>
      {error && <p className="sa-error">{error}</p>}
      <div className="application-list-card">
        <div className="application-list-head">
          <span>Application</span>
          <span>Assigned agent</span>
          <span>Status</span>
          <span>Submitted</span>
          <span>Actions</span>
        </div>
        {items.map((request) => (
          <article className="application-list-row" key={request.id}>
            <span className="application-name">
              <i>
                <FileText />
              </i>
              <span>
                <strong>{request.beneficiaryName || request.service}</strong>
                <small>{request.service} · {request.subService || "General service"}</small>
              </span>
            </span>
            <span className="application-agent">
              <Avatar
                person={{
                  fullName: request.agent,
                  avatarData: request.agentAvatar,
                }}
              />
              <strong>{request.agent || "Assigning…"}</strong>
            </span>
            <span>
              <em
                className={`application-status ${statusClass(request.status)}`}
              >
                {String(request.status).replaceAll("_", " ")}
              </em>
            </span>
            <span className="application-date">
              {request.createdAt
                ? new Date(request.createdAt).toLocaleDateString()
                : "—"}
            </span>
            <span className="customer-application-actions">
              <button onClick={() => { setSelected(request); setTab("steps"); }}>Status view</button>
              <button onClick={() => { setSelected(request); setTab("details"); }}>Open <ChevronRight /></button>
            </span>
          </article>
        ))}
        {!items.length && (
          <div className="empty-list">No applications yet.</div>
        )}
      </div>
      {selected && (
        <div
          className="sa-modal-backdrop"
          onMouseDown={() => setSelected(null)}
        >
          <section
            className="application-detail-modal"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <header>
              <div>
                <span>Application #{selected.id}</span>
                <h2>{selected.beneficiaryName || selected.service}</h2>
                <p>{selected.service} · {selected.subService || "Service request"}</p>
              </div>
              <button aria-label="Close" onClick={() => setSelected(null)}>
                <X />
              </button>
            </header>
            <div className="application-overview">
              <div>
                <small>Status</small>
                <em
                  className={`application-status ${statusClass(selected.status)}`}
                >
                  {String(selected.status).replaceAll("_", " ")}
                </em>
              </div>
              <div>
                <small>Assigned agent</small>
                <strong>{selected.agent || "Awaiting assignment"}</strong>
              </div>
              <div>
                <small>Service beneficiary</small>
                <strong>{selected.beneficiaryName || "Myself"}</strong>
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
            {tab === "details" ? (
              <div className="request-submission-detail">
                <header><div><h3>Submitted form</h3><p>Your submitted application answers.</p></div></header>
                <div className="submitted-field-list">
                  {(selected.fields || []).map((field: any) => (
                    <div key={field.fieldId}><span><small>{field.fieldType}</small><strong>{field.label}</strong></span><b>{field.fieldType === "document" ? (field.documentName || "Uploaded document") : (field.value || "â€”")}</b></div>
                  ))}
                  {!selected.fields?.length && <div className="empty-list">No form fields were submitted.</div>}
                </div>
                <header><div><h3>Request documents</h3><p>Documents attached to this application.</p></div></header>
                <div className="request-document-list">
                  {(selected.documents || []).map((document: any) => (
                    <article key={document.id}><i><FileText /></i><span><strong>{document.documentType}</strong><small>{document.memberName} · {document.originalName}</small></span><a href={document.fileData} download={document.originalName}><Download /> Download</a></article>
                  ))}
                  {!selected.documents?.length && <div className="empty-list">No documents attached.</div>}
                </div>
              </div>
            ) : tab === "steps" ? (
              <div className="application-step-list">
                {selected.steps.map((step: any, index: number) => (
                  <div key={step.id}>
                    <i>{index + 1}</i>
                    <span>
                      <strong>{step.name}</strong>
                      <small>Workflow step {index + 1}</small>
                    </span>
                    <em
                      className={`application-status ${statusClass(step.status)}`}
                    >
                      {step.status}
                    </em>
                    <b>
                      {step.currency} {Number(step.totalPrice).toFixed(2)}
                    </b>
                  </div>
                ))}
              </div>
            ) : (
              <div className="application-charge-list">
                {selected.steps.filter((step: any) => step.chargedAt).map((step: any) => (
                  <article key={step.id}>
                    <header>
                      <span>
                        <strong>{step.name}</strong>
                        <small>Step charge deducted when the agent started this step</small>
                      </span>
                      <b>
                        - {step.currency} {Number(step.totalPrice).toFixed(2)}
                      </b>
                    </header>
                    <dl>
                      <div>
                        <dt>Government fee</dt>
                        <dd>
                          {step.currency}{" "}
                          {Number(step.governmentFee).toFixed(2)}
                        </dd>
                      </div>
                      <div>
                        <dt>Company fee</dt>
                        <dd>
                          {step.currency} {Number(step.companyFee).toFixed(2)}
                        </dd>
                      </div>
                      <div>
                        <dt>VAT</dt>
                        <dd>
                          {step.currency} {Number(step.vat).toFixed(2)}
                        </dd>
                      </div>
                    </dl>
                  </article>
                ))}
                {!selected.steps.some((step: any) => step.chargedAt) && (
                  <div className="empty-list">
                    No charges have been deducted.
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      )}
    </section>
  );
}

function CustomerAgents({ navigate }: { navigate: (page: string) => void }) {
  const [items, setItems] = useState<any[]>([]);
  const [requests, setRequests] = useState<any[]>([]);
  const [selected, setSelected] = useState<any | null>(null);
  useEffect(() => {
    Promise.all([
      api<{ items: any[] }>("/api/customer/agents"),
      api<{ items: any[] }>("/api/customer/requests"),
    ]).then(([agents, applications]) => {
      setItems(agents.items);
      setRequests(applications.items);
    });
  }, []);
  const count = (status: string) =>
    requests.filter((r) => String(r.status).toLowerCase() === status).length;
  const active = requests.filter(
    (r) => !["completed", "cancelled"].includes(String(r.status).toLowerCase()),
  ).length;
  return (
    <section className="assigned-agents-page">
      <div className="agents-hero-layout">
        <div className="agents-hero">
          <div>
            <h1>
              My Services &amp;
              <br />
              Assigned Agents
            </h1>
            <p>Your Phynxa team is here whenever you need support.</p>
            <button onClick={() => navigate("Request service")}>
              <Plus /> Request New Service
            </button>
          </div>
          <img
            src="/figma/assigned-agents-hero.png"
            alt="Customer service agent"
          />
        </div>
        <div className="agent-summary-grid">
          <article className="pink">
            <span>
              Active
              <br />
              Services
            </span>
            <b>{String(active).padStart(2, "0")}</b>
          </article>
          <article className="gold">
            <span>
              Pending
              <br />
              Requests
            </span>
            <b>{String(count("pending")).padStart(2, "0")}</b>
          </article>
          <article className="green">
            <span>Completed</span>
            <b>{String(count("completed")).padStart(2, "0")}</b>
          </article>
          <article className="red">
            <span>
              Assigned
              <br />
              Agents
            </span>
            <b>{String(items.length).padStart(2, "0")}</b>
          </article>
        </div>
      </div>
      <header className="agents-section-title">
        <h2>Services</h2>
        <p>Services and the agents assigned to you</p>
      </header>
      <div className="assigned-service-table">
        <div className="assigned-service-head">
          <span>Service Name</span>
          <span>Assigned Agent</span>
          <span>Status</span>
          <span>Requested For</span>
          <span>Actions</span>
        </div>
        {requests.map((request) => {
          const agent = items.find((a) => a.fullName === request.agent) || {
            fullName: request.agent,
            avatarData: request.agentAvatar,
          };
          return (
            <article key={request.id}>
              <span className="assigned-service-name">
                <i>
                  <FileText />
                </i>
                <span>
                  <strong>{request.service}</strong>
                  <small>{request.subService || "General service"}</small>
                </span>
              </span>
              <span className="assigned-service-agent">
                <Avatar person={agent} />
                <span>
                  <strong>{request.agent || "Assigning…"}</strong>
                  {request.agent && (
                    <button onClick={() => setSelected(agent)}>
                      <UserRound /> Contact
                    </button>
                  )}
                </span>
              </span>
              <span>
                <em
                  className={`application-status ${String(request.status).toLowerCase().replaceAll("_", "-")}`}
                >
                  {String(request.status).replaceAll("_", " ")}
                </em>
              </span>
              <span>
                <em className="requested-for">Me</em>
              </span>
              <button
                className="row-menu"
                disabled={!request.agent}
                onClick={() => setSelected(agent)}
              >
                <MessageCircle />
              </button>
            </article>
          );
        })}
        {!requests.length && (
          <div className="empty-list">No assigned services yet.</div>
        )}
      </div>
      {selected && (
        <div
          className="sa-modal-backdrop contact-agent-backdrop"
          onMouseDown={() => setSelected(null)}
        >
          <section
            className="agent-contact-modal"
            onMouseDown={(e) => e.stopPropagation()}
          >
            <button
              className="agent-contact-close"
              onClick={() => setSelected(null)}
              aria-label="Close"
            >
              <X />
            </button>
            <header>
              <Avatar person={selected} />
              <div>
                <h2>{selected.fullName || "Assigned agent"}</h2>
                <small>Specialization</small>
                <p>
                  <span>Visa Services</span>
                  <span>Business Setup</span>
                </p>
              </div>
            </header>
            <h3>contact us</h3>
            <div className="agent-contact-actions">
              <a
                className="whatsapp"
                href={
                  selected.phone
                    ? `https://wa.me/${String(selected.phone).replace(/\D/g, "")}`
                    : undefined
                }
                aria-label="WhatsApp"
              >
                <WhatsAppIcon />
              </a>
              <a
                href={selected.phone ? `tel:${selected.phone}` : undefined}
                aria-label="Call"
              >
                <PhoneOutgoing />
              </a>
              <button
                onClick={() => {
                  setSelected(null);
                  navigate("Messages");
                }}
                aria-label="Message"
              >
                <MessageCircle />
              </button>
              <button
                onClick={() => {
                  setSelected(null);
                  navigate("Meetings");
                }}
                aria-label="Meeting"
              >
                <Video />
              </button>
            </div>
          </section>
        </div>
      )}
    </section>
  );
}
function CustomerDocuments({ user }: { user: AuthResponse["user"] }) {
  const [items, setItems] = useState<any[]>([]),
    [types, setTypes] = useState<any[]>([]),
    [members, setMembers] = useState<any[]>([]),
    [show, setShow] = useState(false),
    [file, setFile] = useState<{
      name: string;
      mime: string;
      data: string;
      raw: File;
    } | null>(null),
    [ocr, setOcr] = useState({ text: "", name: "", number: "", expiry: "" }),
    [ocrBusy, setOcrBusy] = useState(false),
    [mismatch, setMismatch] = useState<{
      expected: string;
      found: string;
    } | null>(null),
    [pendingPayload, setPendingPayload] = useState<any>(null),
    [error, setError] = useState("");
  const load = () =>
    Promise.all([
      api<{ items: any[] }>("/api/customer/documents"),
      api<{ items: any[] }>("/api/customer/document-types"),
      api<{ items: any[] }>("/api/customer/family-members"),
    ])
      .then(([documents, documentTypes, family]) => {
        setItems(documents.items);
        setTypes(documentTypes.items);
        setMembers(family.items);
      })
      .catch((e) => setError(e.message));
  useEffect(() => {
    void load();
  }, []);
  const daysLeft = (date?: string) =>
    date ? Math.ceil((new Date(date).getTime() - Date.now()) / 86400000) : null;
  function extractExpiry(text: string) {
    const labels =
      /(?:date\s+of\s+(?:expiry|expiration)|expiry\s+date|expiration\s+date|expires?|valid\s+(?:until|to)|exp)\s*[:\-]?\s*/gi;
    const formats =
      /(\d{4}[\/\-.]\d{1,2}[\/\-.]\d{1,2}|\d{1,2}[\/\-.]\d{1,2}[\/\-.]\d{2,4}|\d{1,2}\s+(?:JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)[A-Z]*\s+\d{2,4}|(?:JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)[A-Z]*\s+\d{1,2},?\s+\d{2,4})/i;
    let match: RegExpExecArray | null;
    while ((match = labels.exec(text))) {
      const value = text
        .slice(
          match.index + match[0].length,
          match.index + match[0].length + 40,
        )
        .match(formats)?.[1];
      if (value) {
        const normalized = value.replace(
          /(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/,
          "$3-$2-$1",
        );
        const parsed = new Date(normalized);
        if (!Number.isNaN(parsed.getTime()) && parsed.getFullYear() > 2000)
          return parsed.toISOString().slice(0, 10);
      }
    }
    const compact = text.toUpperCase().replace(/[^A-Z0-9<]/g, "");
    const mrz = compact.match(
      /[A-Z0-9<]{9}[0-9<][A-Z]{3}\d{6}[0-9<][MF<](\d{6})[0-9<]/,
    );
    if (mrz) {
      const yy = Number(mrz[1].slice(0, 2)),
        mm = mrz[1].slice(2, 4),
        dd = mrz[1].slice(4, 6),
        year = yy < 80 ? 2000 + yy : 1900 + yy,
        parsed = new Date(`${year}-${mm}-${dd}T00:00:00Z`);
      if (!Number.isNaN(parsed.getTime()))
        return parsed.toISOString().slice(0, 10);
    }
    return "";
  }
  async function pdfFirstPage(file: File) {
    const pdfjs = await import("pdfjs-dist");
    pdfjs.GlobalWorkerOptions.workerSrc = new URL(
      "pdfjs-dist/build/pdf.worker.min.mjs",
      import.meta.url,
    ).toString();
    const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer() })
        .promise,
      page = await pdf.getPage(1),
      viewport = page.getViewport({ scale: 2 }),
      canvas = document.createElement("canvas"),
      context = canvas.getContext("2d");
    canvas.width = viewport.width;
    canvas.height = viewport.height;
    if (!context) throw new Error("PDF preview is unavailable.");
    await page.render({ canvas, canvasContext: context, viewport }).promise;
    return canvas;
  }
  async function select(selected?: File) {
    if (!selected) return;
    if (
      !["application/pdf", "image/jpeg", "image/png", "image/webp"].includes(
        selected.type,
      ) ||
      selected.size > 8 * 1024 * 1024
    ) {
      setError("Choose a PDF, JPEG, PNG or WebP document under 8 MB.");
      return;
    }
    const data = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error("Unable to read this document."));
      reader.readAsDataURL(selected);
    });
    setError("");
    setFile({ name: selected.name, mime: selected.type, data, raw: selected });
    setOcr({ text: "", name: "", number: "", expiry: "" });
    setOcrBusy(true);
    try {
      const source =
        selected.type === "application/pdf"
          ? await pdfFirstPage(selected)
          : selected;
      const { createWorker } = await import("tesseract.js"),
        worker = await createWorker("eng"),
        result = await worker.recognize(source);
      await worker.terminate();
      const text = result.data.text.slice(0, 20000),
        numberMatch = text.match(
          /(?:passport|document|id|identity)\s*(?:no|number|#)?\s*[:\-]?\s*([A-Z0-9-]{5,20})/i,
        ),
        labelledName = text
          .match(
            /(?:full\s*name|name|given\s*names?)\s*[:\-]\s*([A-Za-z][A-Za-z .'-]{4,80})/i,
          )?.[1]
          ?.trim(),
        lines = text
          .split(/\r?\n/)
          .map((v) => v.trim())
          .filter(
            (v) =>
              /^[A-Za-z][A-Za-z .'-]{4,80}$/.test(v) &&
              !/(passport|identity|nationality|emirates|government|authority)/i.test(
                v,
              ),
          ),
        name =
          labelledName || lines.find((v) => v.split(/\s+/).length >= 2) || "",
        expiry = extractExpiry(text);
      setOcr({ text, name, number: numberMatch?.[1] || "", expiry });
      if (!expiry)
        setError(
          "OCR could not find an expiry date. Please enter it manually before uploading.",
        );
    } catch {
      setError(
        "OCR could not read this document. Please enter the expiry date manually.",
      );
    } finally {
      setOcrBusy(false);
    }
  }
  async function commit(payload: any) {
    try {
      await api("/api/customer/documents", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setShow(false);
      setFile(null);
      setMismatch(null);
      setPendingPayload(null);
      setOcr({ text: "", name: "", number: "", expiry: "" });
      await load();
    } catch (reason) {
      setMismatch(null);
      setError((reason as Error).message);
    }
  }
  async function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file) return;
    const form = new FormData(event.currentTarget),
      memberId = String(form.get("memberId") || ""),
      expectedName =
        memberId === "self"
          ? user.fullName
          : members.find((m) => String(m.id) === memberId)?.fullName ||
            user.fullName;
    const payload = {
      documentTypeId: Number(form.get("documentTypeId")),
      memberId: memberId === "self" ? null : Number(memberId),
      name: String(form.get("name")),
      documentNumber: String(form.get("documentNumber") || ""),
      notes: String(form.get("notes") || ""),
      extractedName: ocr.name,
      ocrText: ocr.text,
      nameMismatchConfirmed: false,
      originalName: file.name,
      mimeType: file.mime,
      fileData: file.data,
      expiresAt: String(form.get("expiresAt") || "") || null,
    };
    const normalized = (value: string) =>
      value.toLowerCase().replace(/[^a-z]/g, "");
    if (
      ocr.name &&
      expectedName &&
      normalized(ocr.name) !== normalized(expectedName) &&
      !normalized(ocr.name).includes(normalized(expectedName)) &&
      !normalized(expectedName).includes(normalized(ocr.name))
    ) {
      setPendingPayload(payload);
      setMismatch({ expected: expectedName, found: ocr.name });
      return;
    }
    try {
      await commit(payload);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function removeDocument(id: number) {
    if (!window.confirm("Delete this document permanently?")) return;
    try {
      await api(`/api/customer/documents/${id}`, { method: "DELETE" });
      await load();
    } catch (reason) {
      setError((reason as Error).message);
    }
  }
  async function updateDocumentExpiry(id: number, expiresAt: string) {
    try {
      await api(`/api/customer/documents/${id}/expiry`, {
        method: "PATCH",
        body: JSON.stringify({ expiresAt: expiresAt || null }),
      });
      setItems((current) =>
        current.map((item) =>
          item.id === id ? { ...item, expiresAt: expiresAt || null } : item,
        ),
      );
      setError("");
    } catch (reason) {
      setError((reason as Error).message);
    }
  }
  const total = items.length,
    active = items.filter(
      (d) => !d.expiresAt || daysLeft(d.expiresAt)! < 31,
    ).length,
    expiring = items.filter((d) => {
      const n = daysLeft(d.expiresAt);
      return n !== null && n >= 0 && n <= 30;
    }).length;
  if (show)
    return (
      <section className="figma-document-upload">
        <form onSubmit={upload}>
          <header>
            <FileText />
            <h1>Upload Document</h1>
          </header>
          {error && <p className="sa-error">{error}</p>}
          <div className="document-upload-grid">
            <label>
              Service Name
              <input value="Phynxa Services" readOnly />
            </label>
            <label>
              Member Name
              <select name="memberId" required>
                <option value="self">{user.fullName}</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.fullName}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Document Type
              <select name="documentTypeId" required defaultValue="">
                <option value="" disabled>
                  Select document type...
                </option>
                {types.map((type) => (
                  <option key={type.id} value={type.id}>
                    {type.name}
                  </option>
                ))}
              </select>
            </label>
            <div
              className="document-upload-drop"
              onDragEnter={(event) => {
                event.preventDefault();
                event.currentTarget.classList.add("drag-active");
              }}
              onDragOver={(event) => {
                event.preventDefault();
                event.dataTransfer.dropEffect = "copy";
                event.currentTarget.classList.add("drag-active");
              }}
              onDragLeave={(event) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node))
                  event.currentTarget.classList.remove("drag-active");
              }}
              onDrop={(event) => {
                event.preventDefault();
                event.currentTarget.classList.remove("drag-active");
                void select(event.dataTransfer.files?.[0]);
              }}
            >
              <h3>Upload Documents</h3>
              <FolderUp />
              <p>Drag &amp; drop or click to upload</p>
              <small>Images and PDF files supported</small>
              <label>
                <input
                  type="file"
                  accept="application/pdf,image/jpeg,image/png,image/webp"
                  onChange={(e) => void select(e.target.files?.[0])}
                />
                <span>{file ? "Replace file" : "Choose file"}</span>
              </label>
              {file && (
                <div className="selected-document">
                  <FileText />
                  <span>
                    <strong>{file.name}</strong>
                    <small>
                      {(file.raw.size / 1048576).toFixed(1)} MB{" "}
                      {ocrBusy ? "· Reading with OCR…" : ""}
                    </small>
                  </span>
                  <button type="button" onClick={() => setFile(null)}>
                    <Trash2 />
                  </button>
                </div>
              )}
            </div>
            <label className="notes">
              Additional Notes
              <textarea
                name="notes"
                placeholder="Add any additional notes or comments..."
              />
            </label>
            <div className="ocr-fields">
              <label>
                Document name
                <input
                  name="name"
                  required
                  key={file?.name || "empty-document-name"}
                  defaultValue={file?.name.replace(/\.[^.]+$/, "") || ""}
                />
              </label>
              <label>
                Document number
                <input
                  name="documentNumber"
                  value={ocr.number}
                  onChange={(e) => setOcr({ ...ocr, number: e.target.value })}
                />
              </label>
              <label>
                Expiry date
                <input
                  name="expiresAt"
                  type="date"
                  value={ocr.expiry}
                  onChange={(e) => setOcr({ ...ocr, expiry: e.target.value })}
                />
              </label>
              {ocr.name && (
                <p>
                  OCR detected name: <strong>{ocr.name}</strong>
                </p>
              )}
            </div>
          </div>
          <footer>
            <button type="button" onClick={() => setShow(false)}>
              ← Cancel
            </button>
            <button className="save-document" disabled={!file || ocrBusy}>
              <UploadCloud /> Save &amp; Upload
            </button>
          </footer>
        </form>
        {mismatch && (
          <div className="sa-modal-backdrop">
            <section className="ocr-warning">
              <header>
                <h2>Name does not match</h2>
                <button onClick={() => setMismatch(null)}>
                  <X />
                </button>
              </header>
              <p>
                This document appears to belong to{" "}
                <strong>{mismatch.found}</strong>, but you selected{" "}
                <strong>{mismatch.expected}</strong>.
              </p>
              <p>
                Do you want to change the selected member or upload it as it is?
              </p>
              <footer>
                <button
                  onClick={() => {
                    setMismatch(null);
                    setPendingPayload(null);
                  }}
                >
                  Change member
                </button>
                <button
                  className="sa-primary"
                  onClick={() =>
                    void commit({
                      ...pendingPayload,
                      nameMismatchConfirmed: true,
                    })
                  }
                >
                  Submit as it is
                </button>
              </footer>
            </section>
          </div>
        )}
      </section>
    );
  return (
    <section className="customer-documents figma-documents">
      <div className="documents-hero-layout">
        <div className="documents-hero">
          <div>
            <h1>My Documents</h1>
            <p>Keep every important document secure and easy to find.</p>
            <button onClick={() => setShow(true)}>
              <FolderUp /> Upload Document
            </button>
          </div>
          <img src="/figma/documents-hero-2.png" alt="Document folder" />
        </div>
        <div className="agent-summary-grid">
          <article className="pink">
            <span>
              Total
              <br />
              Documents
            </span>
            <b>{String(total).padStart(2, "0")}</b>
          </article>
          <article className="gold">
            <span>
              Missing
              <br />
              Documents
            </span>
            <b>{String(Math.max(types.length - total, 0)).padStart(2, "0")}</b>
          </article>
          <article className="green">
            <span>
              Active
              <br />
              Documents
            </span>
            <b>{String(active).padStart(2, "0")}</b>
          </article>
          <article className="red">
            <span>
              Expiring
              <br />
              Soon
            </span>
            <b>{String(expiring).padStart(2, "0")}</b>
          </article>
        </div>
      </div>
      <header className="agents-section-title">
        <h2>Uploaded Documents</h2>
        <button onClick={() => setShow(true)}>
          <Plus /> Upload
        </button>
      </header>
      {error && <p className="sa-error">{error}</p>}
      <div className="document-data-table">
        <div className="document-data-head">
          <span>Document Type</span>
          <span>Document Number</span>
          <span>Expiry Date</span>
          <span>Days Left</span>
          <span>Status</span>
          <span>Member</span>
          <span>Actions</span>
        </div>
        {items.map((document) => {
          const left = daysLeft(document.expiresAt);
          return (
            <article key={document.id}>
              <span className="document-type-cell">
                <i>
                  <FileText />
                </i>
                <strong>{document.documentType || document.name}</strong>
              </span>
              <span>{document.documentNumber || "—"}</span>
              <input
                className="document-expiry-input"
                type="date"
                value={
                  document.expiresAt
                    ? String(document.expiresAt).slice(0, 10)
                    : ""
                }
                onChange={(event) =>
                  void updateDocumentExpiry(document.id, event.target.value)
                }
                aria-label={`Expiry date for ${document.documentType || document.name}`}
              />
              <span>{left === null ? "—" : `${left} days`}</span>
              <span>
                <em
                  className={`application-status ${left !== null && left < 0 ? "rejected" : document.status}`}
                >
                  {left !== null && left < 0 ? "Expired" : document.status}
                </em>
              </span>
              <span className="document-member-cell">
                <strong>{document.memberName || user.fullName}</strong>
                <small>{document.memberRelationship || "Myself"}</small>
              </span>
              <span className="document-row-actions">
                <a href={document.fileData} target="_blank" rel="noreferrer">
                  View
                </a>
                <button
                  onClick={() => void removeDocument(document.id)}
                  title="Delete document"
                >
                  <Trash2 />
                </button>
              </span>
            </article>
          );
        })}
        {!items.length && (
          <div className="empty-list">No documents uploaded yet.</div>
        )}
      </div>
    </section>
  );
}
function CustomerList({
  endpoint,
  title,
}: {
  endpoint: string;
  title: string;
}) {
  const [items, setItems] = useState<any[]>([]);
  useEffect(() => {
    api<{ items: any[] }>(`/api/customer/${endpoint}`).then((r) =>
      setItems(r.items),
    );
  }, [endpoint]);
  return (
    <section>
      <header className="section-title">
        <div>
          <h1>{title}</h1>
          <p>Your secure account records.</p>
        </div>
      </header>
      <DataTable items={items} />
    </section>
  );
}
function DataTable({ items }: { items: any[] }) {
  const keys = items[0]
    ? Object.keys(items[0]).filter((k) => !k.toLowerCase().includes("avatar"))
    : [];
  return (
    <div className="sa-table-wrap">
      <table className="sa-table">
        <thead>
          <tr>
            {keys.map((k) => (
              <th key={k}>{k.replace(/([A-Z])/g, " $1")}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {items.map((item, i) => (
            <tr key={item.id || i}>
              {keys.map((k) => (
                <td key={k}>
                  {k.toLowerCase().includes("at") && item[k]
                    ? new Date(item[k]).toLocaleString()
                    : String(item[k] ?? "—")}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!items.length && <div className="empty-list">No records yet.</div>}
    </div>
  );
}
function Avatar({ person }: { person: any }) {
  const initials = String(person.fullName || "U")
    .split(" ")
    .map((x: string) => x[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <span className="table-avatar">
      {person.avatarData ? <img src={person.avatarData} alt="" /> : initials}
    </span>
  );
}
