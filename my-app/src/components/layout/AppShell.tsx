import { useEffect, useState, type ReactNode } from "react";
import {
  Bell,
  ChevronDown,
  Globe2,
  LogOut,
  Menu,
  PanelLeftClose,
  X,
} from "lucide-react";
import { api, type AuthResponse } from "../../api";
import { useI18n, type Language } from "../../i18n/I18nContext";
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
    [languageOpen, setLanguageOpen] = useState(false);
  const { language, setLanguage, t } = useI18n();
  const RoleIcon = roleIcon[user.role];
  const initials = user.fullName
    .split(" ")
    .map((n) => n[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  const loadNotices = () => {
    if (user.role === "super_admin")
      api<{ items: Notice[] }>("/api/super-admin/notifications")
        .then((r) => setNotices(r.items))
        .catch(() => {});
  };
  useEffect(loadNotices, [user.role]);
  const unread = notices.filter((n) => !n.readAt).length;
  async function openNotice(n: Notice) {
    if (!n.readAt) {
      await api(`/api/super-admin/notifications/${n.id}/read`, {
        method: "PATCH",
      });
      loadNotices();
    }
    setNoticeOpen(false);
    if (n.link) onNavigate?.(n.link);
  }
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
        <button className="workspace-card">
          <span className="workspace-mark">
            <RoleIcon />
          </span>
          <span className="workspace-copy">
            <strong>
              {t(
                user.role === "super_admin"
                  ? "Phynxa Platform"
                  : "Phynxa Workspace",
              )}
            </strong>
            <small>{t(roleLabels[user.role])}</small>
          </span>
          <ChevronDown size={16} />
        </button>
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
        <div className="sidebar-user">
          <span className="avatar">{initials}</span>
          <span>
            <strong>{user.fullName}</strong>
            <small>{user.email}</small>
          </span>
          <button aria-label="Log out" onClick={onLogout}>
            <LogOut />
          </button>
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
            <div className="top-user">
              <span className="avatar">{initials}</span>
              <span>
                <strong>{user.fullName}</strong>
                <small>{t(roleLabels[user.role])}</small>
              </span>
              <ChevronDown />
            </div>
          </div>
        </header>
        <main className="dashboard-main">{children}</main>
      </section>
    </div>
  );
}
