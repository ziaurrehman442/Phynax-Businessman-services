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
import { Commissions, ProviderManagement, WebServices } from "../WebServices";
import { lazy, Suspense } from "react";
const CustomerBot=lazy(()=>import("../CustomerBot"));
const WebsiteBuilder=lazy(()=>import("../WebsiteBuilder").then(module=>({default:module.WebsiteBuilder})));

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
  if(user.role==="user" && page==="Domains & hosting") return <WebServices user={user} navigate={navigate}/>;
  if(user.role==="user" && page==="AI Agent")return <Suspense fallback={<p>Loading agent…</p>}><CustomerBot key={user.id}/></Suspense>;
  if(user.role==="user" && page==="Build Your Website") return <Suspense fallback={<div className="sa-state">Loading website studio…</div>}><WebsiteBuilder key={user.id} userId={user.id} navigate={navigate}/></Suspense>;
  if(user.role==="agent" && page==="Referral commissions") return <Commissions/>;
  if(user.role==="agent" && page==="Settings") return <><Commissions compact/><Page user={user} navigate={navigate}/></>;
  if(user.role==="super_admin" && page==="Hosting providers") return <ProviderManagement/>;
  return <Page user={user} navigate={navigate} />;
}
