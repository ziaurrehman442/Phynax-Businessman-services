import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Bell,
  Bot,
  Check,
  ChevronDown,
  Globe2,
  LogOut,
  Menu,
  PanelLeftClose,
  Settings,
  X,
} from "lucide-react";
import { api, type AuthResponse } from "../../api";
import { subscribeRealtime } from "../../realtime";
import { useI18n, type Language } from "../../i18n/I18nContext";
import { ProfileSettings, type Profile } from "../profile/ProfileSettings";
import { navigation, roleIcon, roleLabels } from "./navigation";
type Notice = {
  id: number;
  title: string;
  message: string;
  readAt?: string;
  createdAt: string;
  link?: string;
};
export function AppShell({
  user,
  onLogout,
  children,
  activePage = "Dashboard",
  onNavigate,
  pageDescription,
}: {
  user: AuthResponse["user"];
  onLogout: () => void;
  children: ReactNode;
  activePage?: string;
  onNavigate?: (page: string) => void;
  pageDescription?: string;
}) {
  const [open, setOpen] = useState(false),
    [collapsed, setCollapsed] = useState(false),
    [notices, setNotices] = useState<Notice[]>([]),
    [noticeOpen, setNoticeOpen] = useState(false),
    [languageOpen, setLanguageOpen] = useState(false),
    [workspaceOpen, setWorkspaceOpen] = useState(false),
    [accountOpen, setAccountOpen] = useState(false),
    [settingsOpen, setSettingsOpen] = useState(false),
    [aiAlert, setAiAlert] = useState<string | null>(null),
    [whatsappAlert, setWhatsappAlert] = useState<{title:string;message:string;connected:boolean}|null>(null),
    [profile, setProfile] = useState<Profile | null>(null);
  const { language, setLanguage, t } = useI18n();
  const noticeSyncTimer = useRef<number | undefined>(undefined);
  const RoleIcon = roleIcon[user.role];
  useEffect(() => {
    api<Profile>("/api/profile")
      .then((p) => {
        setProfile(p);
        if (p.locale) setLanguage(p.locale);
      })
      .catch(() => {});
  }, [user.id]);
  const loadNotices = () => {
    api<{ items: Notice[] }>("/api/communications/notifications")
      .then((r) => setNotices(r.items))
      .catch(() => {});
  };
  useEffect(() => {
    loadNotices();
  }, [user.role]);
  useEffect(
    () =>
      subscribeRealtime((event) => {
        if (event.type.startsWith("notification.")) {
          window.clearTimeout(noticeSyncTimer.current);
          noticeSyncTimer.current = window.setTimeout(loadNotices, 300);
        }
        if (event.type === "notification.created") {
          const title = String(event.data.title || "");
          if (/^WhatsApp (?:connected|logged out|disconnected)/i.test(title))
            setWhatsappAlert({ title, message:String(event.data.message || ""), connected:/connected/i.test(title) });
        }
        if (event.type === "ai.message" && activePage !== "AI chat") {
          setAiAlert(String(event.data.content || "Phynxa AI has replied to your message."));
        }
      }),
    [user.id, activePage],
  );
  useEffect(() => {
    if (!whatsappAlert) return;
    const timer = window.setTimeout(() => setWhatsappAlert(null), 9000);
    return () => window.clearTimeout(timer);
  }, [whatsappAlert]);
  const displayName = profile?.fullName || user.fullName,
    initials = displayName
      .split(" ")
      .map((n) => n[0])
      .join("")
      .slice(0, 2)
      .toUpperCase(),
    workspaceName =
      profile?.organizationName ||
      (user.role === "super_admin"
        ? "Phynxa Platform"
        : `${displayName}'s workspace`),
    unread = notices.filter((n) => !n.readAt).length;
  async function openNotice(n: Notice) {
    if (!n.readAt) {
      setNotices((items) =>
        items.map((item) =>
          item.id === n.id
            ? { ...item, readAt: new Date().toISOString() }
            : item,
        ),
      );
      await api(`/api/communications/notifications/${n.id}/read`, {
        method: "PATCH",
      });
    }
    setNoticeOpen(false);
    if (n.link) onNavigate?.(n.link);
  }
  const Avatar = ({ small = false }: { small?: boolean }) => (
    <span className={`avatar ${small ? "small" : ""}`}>
      {profile?.avatarData ? <img src={profile.avatarData} alt="" /> : initials}
    </span>
  );
  return (
    <div className={`app-shell ${collapsed ? "is-collapsed" : ""}`}>
      {open && (
        <button
          className="sidebar-scrim"
          aria-label="Close menu"
          onClick={() => setOpen(false)}
        />
      )}
      <aside className={`app-sidebar ${open ? "mobile-open" : ""}`}>
        <div className="side-brand">
          <img src="/phynxa-logo.svg" alt="Phynxa" />
          <button className="side-close" onClick={() => setOpen(false)}>
            <X />
          </button>
        </div>
        <div className="workspace-menu">
          <button
            className="workspace-card"
            onClick={() => setWorkspaceOpen(!workspaceOpen)}
          >
            <span className="workspace-mark">
              <RoleIcon />
            </span>
            <span className="workspace-copy">
              <strong>{workspaceName}</strong>
              <small>{t(roleLabels[user.role])}</small>
            </span>
            <ChevronDown size={16} />
          </button>
          {workspaceOpen && (
            <div className="workspace-dropdown">
              <button>
                <Check />
                <span>
                  <strong>{workspaceName}</strong>
                  <small>{t(roleLabels[user.role])}</small>
                </span>
              </button>
            </div>
          )}
        </div>
        <nav aria-label="Main navigation">
          {navigation[user.role].map((group, index) => (
            <div className="nav-group" key={index}>
              {group.label && <p>{t(group.label)}</p>}
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    className={activePage === item.label ? "nav-active" : ""}
                    key={item.label}
                    onClick={() => {
                      onNavigate?.(item.label);
                      setOpen(false);
                    }}
                    title={t(item.label)}
                  >
                    <Icon />
                    <span>{t(item.label)}</span>
                    {item.badge && <b>{item.badge}</b>}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>
        <div className="account-menu">
          <button
            className="sidebar-user"
            onClick={() => setAccountOpen(!accountOpen)}
          >
            <Avatar />
            <span>
              <strong>{displayName}</strong>
              <small>{t(roleLabels[user.role])}</small>
            </span>
            <ChevronDown />
          </button>
          {accountOpen && (
            <div className="account-dropdown">
              <button
                onClick={() => {
                  setSettingsOpen(true);
                  setAccountOpen(false);
                }}
              >
                <Settings />
                <span>{t("Profile settings")}</span>
              </button>
              <button onClick={onLogout}>
                <LogOut />
                <span>{t("Log out")}</span>
              </button>
            </div>
          )}
        </div>
      </aside>
      <section className="app-stage">
        <header className="topbar">
          <button
            className="mobile-menu"
            aria-label="Open menu"
            onClick={() => setOpen(true)}
          >
            <Menu />
          </button>
          <button
            className="collapse-button"
            aria-label="Toggle sidebar"
            onClick={() => setCollapsed(!collapsed)}
          >
            <PanelLeftClose />
          </button>
          <div className="top-page">
            <strong>{t(activePage)}</strong>
            <span>
              {pageDescription
                ? t(pageDescription)
                : t("Platform control center")}
            </span>
          </div>
          <div className="top-actions">
            <div className="language-menu">
              <button
                className="language-trigger"
                onClick={() => setLanguageOpen(!languageOpen)}
              >
                <Globe2 />
                <span>{language.toUpperCase()}</span>
                <ChevronDown />
              </button>
              {languageOpen && (
                <div className="language-dropdown">
                  {(
                    [
                      ["en", "🇬🇧", "English"],
                      ["ar", "🇦🇪", "العربية"],
                      ["fr", "🇫🇷", "Français"],
                      ["ur", "🇵🇰", "اردو"],
                    ] as [Language, string, string][]
                  ).map(([code, flag, label]) => (
                    <button
                      className={language === code ? "selected" : ""}
                      key={code}
                      onClick={() => {
                        setLanguage(code);
                        setLanguageOpen(false);
                      }}
                    >
                      <span>{flag}</span>
                      {label}
                      {language === code && <b>✓</b>}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="notification-menu">
              <button
                className="icon-button notification-button"
                aria-label="Notifications"
                onClick={() => setNoticeOpen(!noticeOpen)}
              >
                <Bell />
                {unread > 0 && <i>{unread > 9 ? "9+" : unread}</i>}
              </button>
              {noticeOpen && (
                <div className="notification-dropdown">
                  <header>
                    <strong>{t("Notifications")}</strong>
                    <button
                      onClick={() => {
                        setNoticeOpen(false);
                        onNavigate?.("Notifications");
                      }}
                    >
                      {t("View all")}
                    </button>
                  </header>
                  {notices.slice(0, 5).map((n) => (
                    <button
                      className={n.readAt ? "" : "unread"}
                      key={n.id}
                      onClick={() => openNotice(n)}
                    >
                      <i />
                      <span>
                        <strong>{n.title}</strong>
                        <small>{n.message}</small>
                      </span>
                    </button>
                  ))}
                  {!notices.length && <p>{t("No notifications")}</p>}
                </div>
              )}
            </div>
          </div>
        </header>
        <main className="dashboard-main">{children}</main>
      </section>
      {settingsOpen && profile && (
        <ProfileSettings
          profile={profile}
          onClose={() => setSettingsOpen(false)}
          onSaved={(p) => {
            setProfile(p);
            setSettingsOpen(false);
          }}
        />
      )}
      {aiAlert && (
        <div className="global-ai-alert" role="alert">
          <Bot />
          <button onClick={() => { setAiAlert(null); onNavigate?.("AI chat"); }}>
            <strong>New message from Phynxa AI</strong>
            <span>{aiAlert}</span>
          </button>
          <button aria-label="Dismiss" onClick={() => setAiAlert(null)}><X /></button>
        </div>
      )}
      {whatsappAlert && (
        <div className={`app-toast ${whatsappAlert.connected ? "success" : "error"}`} role="alert">
          <span>{whatsappAlert.connected ? "✓" : "!"}</span>
          <div><strong>{whatsappAlert.title}</strong><p>{whatsappAlert.message}</p></div>
          <button type="button" aria-label="Dismiss notification" onClick={()=>setWhatsappAlert(null)}>×</button>
        </div>
      )}
    </div>
  );
}
