import { lazy,Suspense,useCallback, useEffect, useState } from "react";
import { api, setAccessToken, type AuthResponse } from "./api";
import AuthPage from "./pages/AuthPage";
import { AppShell } from "./components/layout/AppShell";
import { RoutedPage } from "./pages/routed/RoutedPage";
import { pageFromPath, pathForPage } from "./routing";
import "./dashboard.css";
import "./charts.css";
import "./search-select.css";
import "./customer-dashboard.css";
import "./service-explorer.css";
import "./member-editor.css";
import "./ui-fixes.css";
import "./customer-account-pages.css";
import "./bank-transfer-fixes.css";
import "./notification-meeting-pages.css";
import "./agent-charge-popup.css";
import "./workflow-editor-fixes.css";
import "./settings-page-fixes.css";
import "./agent-charge-errors.css";

const PrivateWebsitePreview=lazy(()=>import("./pages/PrivateWebsitePreview"));
const isPreview=()=>window.location.pathname.startsWith("/preview/");
export default function App() {
  if(isPreview())return <Suspense fallback={<main className="boot">Opening website preview…</main>}><PrivateWebsitePreview/></Suspense>;
  return <Workspace/>;
}
function Workspace() {
  const [auth, setAuth] = useState<AuthResponse | null>(null);
  const [checking, setChecking] = useState(true);
  const [activePage, setActivePage] = useState("Dashboard");
  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const timeout = window.setTimeout(() => controller.abort(), 10000);
    api<AuthResponse>("/refresh", { method: "POST", signal: controller.signal })
      .then((value) => {
        if (!active) return;
        setAccessToken(value.accessToken);
        setAuth(value);
        const requestedPage = pageFromPath(
          value.user.role,
          window.location.pathname,
        );
        const nextPage = requestedPage || "Dashboard";
        setActivePage(nextPage);
        if (!requestedPage && !isPreview()) {
          window.history.replaceState(
            {},
            "",
            pathForPage(value.user.role, nextPage),
          );
        }
      })
      .catch(() => {
        if (!active) return;
        setAccessToken(null);
        setAuth(null);
        if (window.location.pathname !== "/login" && !isPreview()) {
          window.history.replaceState({}, "", "/login");
        }
      })
      .finally(() => {
        window.clearTimeout(timeout);
        if (active) setChecking(false);
      });
    return () => {
      active = false;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, []);
  const accept = (value: AuthResponse) => {
    setAccessToken(value.accessToken);
    setAuth(value);
    setActivePage("Dashboard");
    if(isPreview())return;
    window.history.replaceState(
      {},
      "",
      pathForPage(value.user.role, "Dashboard"),
    );
  };
  const logout = async () => {
    await api("/logout", { method: "POST" }).catch(() => {});
    setAccessToken(null);
    setAuth(null);
    window.history.replaceState({}, "", "/login");
  };
  const navigate = useCallback(
    (page: string) => {
      if (!auth) return;
      const path = pathForPage(auth.user.role, page);
      setActivePage(page);
      if (window.location.pathname !== path) {
        window.history.pushState({}, "", path);
      }
    },
    [auth],
  );
  useEffect(() => {
    if (!auth) return;
    const handlePopState = () => {
      if(isPreview())return;
      const page = pageFromPath(auth.user.role, window.location.pathname);
      if (page) {
        setActivePage(page);
        return;
      }
      setActivePage("Dashboard");
      window.history.replaceState(
        {},
        "",
        pathForPage(auth.user.role, "Dashboard"),
      );
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [auth]);
  if (checking)
    return (
      <main className="boot">
        <img src="/phynxa-logo.svg" alt="Phynxa" />
        <span className="boot-spinner" />
      </main>
    );
  if (!auth) return <AuthPage onAuthenticated={accept} />;
  return (
    <AppShell
      user={auth.user}
      onLogout={logout}
      activePage={activePage}
      pageDescription={pageDescription(auth.user.role, activePage)}
      onNavigate={navigate}
    >
      <RoutedPage user={auth.user} page={activePage} navigate={navigate} />
    </AppShell>
  );
}
const superDescriptions: Record<string, string> = {
  "Hosting providers":"Manage domain registrars, hosting offers and agent commissions.",
  Dashboard: "Platform control center",
  Companies: "View and manage every organization on Phynxa.",
  "All customers": "Manage platform users and company ownership.",
  "All agents": "Manage platform users and company ownership.",
  Administrators: "Manage platform users and company ownership.",
  Services: "Manage services available across the platform.",
  "Document types": "Manage accepted customer identity and supporting documents.",
  Analytics: "Live financial, request, and agent performance.",
  "Accountants & settlements": "Create accountants, configure commission and manage settlements.",
  Wallet: "Platform wallet and payment totals.",
  Transactions: "All cash, wallet and gateway transactions.",
  "Payment gateway": "Configure Stripe securely for platform payments.",
  "AI assistant":
    "Ask questions about live platform finances, requests and agents.",
  Notifications: "Security, payment, backup and system updates.",
  Backups: "Create and download secure system snapshots.",
  "Audit log": "Review security and administrative events.",
  "System settings": "Configure platform-wide behavior.",
};
const communicationDescriptions: Record<string, string> = {
  Messages: "Real-time messages, support requests and complaints.",
  Meetings: "Schedule and manage secure meetings.",
  "AI chat": "Ask Phynxa AI for help with your workspace.",
  WhatsApp: "Connect numbers, supervise chats and manage AI auto-replies.",
  Notifications: "Messages, meetings, support and system updates.",
};
const adminDescriptions: Record<string, string> = {
  Dashboard: "Company operations overview",
  Customers: "Manage customers owned by your company.",
  Agents: "Manage your company team and assignments.",
  Accountants: "Manage company accounting users.",
  Services: "Configure the services your company provides.",
  Documents: "Review customer documents.",
  Applications: "Assign and track service requests.",
  Transactions: "Company payment activity.",
  Settings: "Company and profile configuration.",
};
const agentDescriptions: Record<string, string> = {
  "Referral commissions":"Your domain and hosting referral earnings.",
  Dashboard: "Your assigned workload and progress.",
  "My clients": "Customers assigned to you.",
  Applications: "Process services step by step.",
  Documents: "Documents for assigned applications.",
  Transactions: "Payments for assigned work.",
  Settings: "Profile and account settings.",
};
const accountantDescriptions:Record<string,string>={Dashboard:"Collections, commission and settlement overview.",Settlements:"Company settlement schedules and history.",Transactions:"Accounting transaction activity.",Settings:"Profile and notification settings."};
const userDescriptions: Record<string, string> = {
  "Build Your Website":"Describe your business, preview a website and download your draft.",
  "Domains & hosting":"Search domain names and manage your hosting.",
  Dashboard: "Your services, documents and account activity.",
  "Our services": "Explore services available to your account.",
  "My applications": "Track your submitted service requests.",
  "Assigned agents": "View the agents helping with your services.",
  Documents: "Manage your personal and service documents.",
  "Family & staff": "Manage people connected to your account.",
  Wallet: "Review your wallet balance and activity.",
  Settings: "Manage your account settings.",
  "Request service": "Submit a new service request.",
};

function pageDescription(role: AuthResponse["user"]["role"], page: string) {
  if (communicationDescriptions[page]) return communicationDescriptions[page];
  if (role === "super_admin") return superDescriptions[page];
  if (role === "admin") return adminDescriptions[page];
  if (role === "agent") return agentDescriptions[page];
  if (role === "accountant") return accountantDescriptions[page];
  return userDescriptions[page];
}
