import { AdminContent } from "../admin/AdminApp";
import type { PageRegistry, RoutedPageProps } from "./types";

function adminPage(page: string) {
  return function AdminPage({ user, navigate }: RoutedPageProps) {
    return <AdminContent user={user} page={page as never} navigate={navigate} />;
  };
}

export const AdminDashboardPage = adminPage("Dashboard");
export const AdminCustomersPage = adminPage("Customers");
export const AdminAgentsPage = adminPage("Agents");
export const AdminAccountantsPage = adminPage("Accountants");
export const AdminServicesPage = adminPage("Services");
export const AdminDocumentsPage = adminPage("Documents");
export const AdminApplicationsPage = adminPage("Applications");
export const AdminTransactionsPage = adminPage("Transactions");
export const AdminSettingsPage = adminPage("Settings");

export const adminPages: PageRegistry = {
  Dashboard: AdminDashboardPage,
  Customers: AdminCustomersPage,
  Agents: AdminAgentsPage,
  Accountants: AdminAccountantsPage,
  Services: AdminServicesPage,
  Documents: AdminDocumentsPage,
  Applications: AdminApplicationsPage,
  Transactions: AdminTransactionsPage,
  Settings: AdminSettingsPage,
};
