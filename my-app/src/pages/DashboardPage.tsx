import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Clock3,
  FileWarning,
  Headphones,
  Plus,
  TrendingUp,
  Users,
  WalletCards,
} from "lucide-react";
import type { AuthResponse } from "../api";
import type { Role } from "../components/layout/navigation";

const dashboards: Record<
  Role,
  {
    eyebrow: string;
    metrics: {
      label: string;
      value: string;
      change: string;
      icon: typeof Users;
    }[];
    activity: string[];
    sideTitle: string;
    sideItems: string[];
    action: string;
  }
> = {
  user: {
    eyebrow: "Your service workspace",
    metrics: [
      {
        label: "Active services",
        value: "3",
        change: "2 in progress",
        icon: TrendingUp,
      },
      {
        label: "Assigned agents",
        value: "2",
        change: "Both available",
        icon: Headphones,
      },
      {
        label: "Documents",
        value: "18",
        change: "1 expiring soon",
        icon: FileWarning,
      },
      {
        label: "Wallet balance",
        value: "AED 1,240",
        change: "Updated today",
        icon: WalletCards,
      },
    ],
    activity: [
      "Business licence renewal moved to review",
      "Your passport document was approved",
      "Agent Sarah sent you a message",
    ],
    sideTitle: "Upcoming deadlines",
    sideItems: [
      "Trade licence · 18 Nov",
      "Emirates ID · 02 Dec",
      "Visa renewal · 14 Dec",
    ],
    action: "Request a service",
  },
  agent: {
    eyebrow: "Agent workspace",
    metrics: [
      {
        label: "Assigned clients",
        value: "24",
        change: "+3 this week",
        icon: Users,
      },
      {
        label: "Open applications",
        value: "12",
        change: "4 need attention",
        icon: Clock3,
      },
      {
        label: "Completed this month",
        value: "31",
        change: "+18% vs last month",
        icon: CheckCircle2,
      },
      {
        label: "Response time",
        value: "8m",
        change: "Within target",
        icon: TrendingUp,
      },
    ],
    activity: [
      "New client assigned: Noor Trading",
      "Document uploaded for application #1048",
      "Customer replied to visa request",
    ],
    sideTitle: "Today’s priorities",
    sideItems: [
      "4 documents to review",
      "3 customers awaiting reply",
      "2 applications due today",
    ],
    action: "Open applications",
  },
  admin: {
    eyebrow: "Company workspace",
    metrics: [
      {
        label: "Total customers",
        value: "286",
        change: "+12 this month",
        icon: Users,
      },
      {
        label: "Active agents",
        value: "18",
        change: "15 online now",
        icon: Headphones,
      },
      { label: "Open services", value: "64", change: "9 urgent", icon: Clock3 },
      {
        label: "Monthly revenue",
        value: "AED 84.2K",
        change: "+8.4% vs last month",
        icon: WalletCards,
      },
    ],
    activity: [
      "Agent Ahmed completed application #1039",
      "New customer joined your company",
      "Visa service pricing was updated",
    ],
    sideTitle: "Team workload",
    sideItems: [
      "Ahmed · 12 active cases",
      "Sarah · 9 active cases",
      "Omar · 7 active cases",
    ],
    action: "Add customer",
  },
  accountant: {
    eyebrow: "Accounting workspace",
    metrics: [
      { label: "Cash collections", value: "AED 0", change: "Today", icon: WalletCards },
      { label: "Gateway collections", value: "AED 0", change: "Today", icon: TrendingUp },
      { label: "Commission", value: "AED 0", change: "Current period", icon: CheckCircle2 },
      { label: "Settlement", value: "AED 0", change: "Current position", icon: Clock3 },
    ],
    activity: ["Settlement ledger ready", "Commission schedule available", "Collection reports available"],
    sideTitle: "Accounting priorities",
    sideItems: ["Review collections", "Check settlement position", "Confirm schedule"],
    action: "Open settlements",
  },
  super_admin: {
    eyebrow: "Platform control center",
    metrics: [
      {
        label: "Active companies",
        value: "48",
        change: "+4 this month",
        icon: Users,
      },
      {
        label: "Total customers",
        value: "4,826",
        change: "+9.2% growth",
        icon: TrendingUp,
      },
      {
        label: "Platform agents",
        value: "312",
        change: "267 online today",
        icon: Headphones,
      },
      {
        label: "Monthly volume",
        value: "AED 1.28M",
        change: "+14% vs last month",
        icon: WalletCards,
      },
    ],
    activity: [
      "New company awaiting approval",
      "Security policy updated by platform admin",
      "Organization Al Noor reached 1,000 clients",
    ],
    sideTitle: "Platform health",
    sideItems: [
      "API availability · 99.99%",
      "Queue processing · Healthy",
      "Database backups · Current",
    ],
    action: "Add company",
  },
};
function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}
export function DashboardPage({ user }: { user: AuthResponse["user"] }) {
  const data = dashboards[user.role];
  const first = user.fullName.split(" ")[0];
  return (
    <>
      <section className="dash-heading">
        <div>
          <p>{data.eyebrow}</p>
          <h1>
            {greeting()}, {first}
          </h1>
          <span>Here’s what’s happening across your workspace today.</span>
        </div>
        <button className="primary-action">
          <Plus /> {data.action}
        </button>
      </section>
      <section className="dash-filters">
        <button>
          <CalendarDays /> Date range <i />
          Last 30 days <ChevronDown />
        </button>
        {user.role !== "user" && (
          <button>
            <Headphones /> {user.role === "super_admin" ? "Company" : "Agent"}{" "}
            <i />
            All {user.role === "super_admin" ? "companies" : "agents"}{" "}
            <ChevronDown />
          </button>
        )}
      </section>
      <section className="metric-grid">
        {data.metrics.map(({ label, value, change, icon: Icon }) => (
          <article className="metric-card" key={label}>
            <div>
              <p>{label}</p>
              <strong>{value}</strong>
              <span>{change}</span>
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
              <h2>Workspace overview</h2>
              <p>Activity over the selected period</p>
            </div>
            <button>
              View report <ArrowRight />
            </button>
          </div>
          <div className="chart">
            <div className="chart-labels">
              <span>100</span>
              <span>75</span>
              <span>50</span>
              <span>25</span>
              <span>0</span>
            </div>
            <div className="chart-plot">
              <i />
              <i />
              <i />
              <i />
              <i />
              <svg
                viewBox="0 0 900 230"
                preserveAspectRatio="none"
                aria-label="Activity trend"
              >
                <defs>
                  <linearGradient id="area" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#0098ad" stopOpacity=".22" />
                    <stop offset="1" stopColor="#0098ad" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <path
                  className="area"
                  d="M0 190 C100 170 120 175 210 140 S360 170 450 105 S610 130 700 70 S820 95 900 34 L900 230 L0 230Z"
                />
                <path
                  className="line"
                  d="M0 190 C100 170 120 175 210 140 S360 170 450 105 S610 130 700 70 S820 95 900 34"
                />
              </svg>
              <div className="chart-dates">
                <span>Oct 12</span>
                <span>Oct 19</span>
                <span>Oct 26</span>
                <span>Nov 2</span>
                <span>Nov 10</span>
              </div>
            </div>
          </div>
        </article>
        <article className="side-card">
          <div className="card-heading">
            <div>
              <h2>{data.sideTitle}</h2>
              <p>Live workspace summary</p>
            </div>
          </div>
          <div className="side-list">
            {data.sideItems.map((item, index) => (
              <div key={item}>
                <span>{index + 1}</span>
                <p>{item}</p>
                <ChevronDown />
              </div>
            ))}
          </div>
          <button className="wide-link">
            View all <ArrowRight />
          </button>
        </article>
      </section>
      <section className="activity-card">
        <div className="card-heading">
          <div>
            <h2>Recent activity</h2>
            <p>Latest updates for your account</p>
          </div>
          <button>
            View all <ArrowRight />
          </button>
        </div>
        <div className="activity-list">
          {data.activity.map((item, index) => (
            <div key={item}>
              <i>
                {index === 0 ? (
                  <CheckCircle2 />
                ) : index === 1 ? (
                  <FileWarning />
                ) : (
                  <Clock3 />
                )}
              </i>
              <p>
                {item}
                <span>
                  {index + 1} hour{index ? "s" : ""} ago
                </span>
              </p>
              <ArrowRight />
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
