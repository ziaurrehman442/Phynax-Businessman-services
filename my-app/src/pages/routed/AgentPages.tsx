import { AgentContent } from "../agent/AgentApp";
import type { PageRegistry, RoutedPageProps } from "./types";

function agentPage(page: string) {
  return function AgentPage({ user, navigate }: RoutedPageProps) {
    return <AgentContent user={user} page={page} navigate={navigate} />;
  };
}

export const AgentDashboardPage = agentPage("Dashboard");
export const AgentClientsPage = agentPage("My clients");
export const AgentApplicationsPage = agentPage("Applications");
export const AgentDocumentsPage = agentPage("Documents");
export const AgentTransactionsPage = agentPage("Transactions");
export const AgentSettingsPage = agentPage("Settings");

export const agentPages: PageRegistry = {
  Dashboard: AgentDashboardPage,
  "My clients": AgentClientsPage,
  Applications: AgentApplicationsPage,
  Documents: AgentDocumentsPage,
  Transactions: AgentTransactionsPage,
  Settings: AgentSettingsPage,
};
