import type { AuthResponse } from "../../api";
import { adminPages } from "./AdminPages";
import { agentPages } from "./AgentPages";
import {
  communicationPages,
  NotificationsPage,
} from "./CommunicationPages";
import { superAdminPages } from "./SuperAdminPages";
import type { PageRegistry } from "./types";
import { userPages } from "./UserPages";
import { accountantPages } from "./AccountantPages";

const rolePages: Record<AuthResponse["user"]["role"], PageRegistry> = {
  user: { ...userPages, ...communicationPages, Notifications: NotificationsPage },
  agent: {
    ...agentPages,
    ...communicationPages,
    Notifications: NotificationsPage,
  },
  admin: {
    ...adminPages,
    ...communicationPages,
    Notifications: NotificationsPage,
  },
  accountant: accountantPages,
  super_admin: {
    ...superAdminPages,
    ...communicationPages,
    Notifications: NotificationsPage,
  },
};

export function RoutedPage({
  user,
  page,
  navigate,
}: {
  user: AuthResponse["user"];
  page: string;
  navigate: (page: string) => void;
}) {
  const Page = rolePages[user.role][page] || rolePages[user.role].Dashboard;
  return <Page user={user} navigate={navigate} />;
}
