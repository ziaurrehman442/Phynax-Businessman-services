import { SuperContent, type Page } from "../super-admin/SuperAdminApp";
import type { PageRegistry, RoutedPageProps } from "./types";

function superAdminPage(page: Page) {
  return function SuperAdminPage({ user, navigate }: RoutedPageProps) {
    return (
      <SuperContent
        user={user}
        page={page}
        navigate={(nextPage) => navigate(nextPage)}
      />
    );
  };
}

export const SuperDashboardPage = superAdminPage("Dashboard");
export const CompaniesPage = superAdminPage("Companies");
export const AllCustomersPage = superAdminPage("All customers");
export const AllAgentsPage = superAdminPage("All agents");
export const AdministratorsPage = superAdminPage("Administrators");
export const PlatformServicesPage = superAdminPage("Services");
export const DocumentTypesPage = superAdminPage("Document types");
export const AnalyticsPage = superAdminPage("Analytics");
export const AccountingPage = superAdminPage("Accountants & settlements");
export const PlatformWalletPage = superAdminPage("Wallet");
export const PlatformTransactionsPage = superAdminPage("Transactions");
export const PaymentGatewayPage = superAdminPage("Payment gateway");
export const AiAssistantPage = superAdminPage("AI assistant");
export const PlatformNotificationsPage = superAdminPage("Notifications");
export const BackupsPage = superAdminPage("Backups");
export const AuditLogPage = superAdminPage("Audit log");
export const SystemSettingsPage = superAdminPage("System settings");

export const superAdminPages: PageRegistry = {
  Dashboard: SuperDashboardPage,
  Companies: CompaniesPage,
  "All customers": AllCustomersPage,
  "All agents": AllAgentsPage,
  Administrators: AdministratorsPage,
  Services: PlatformServicesPage,
  "Document types": DocumentTypesPage,
  Analytics: AnalyticsPage,
  "Accountants & settlements": AccountingPage,
  Wallet: PlatformWalletPage,
  Transactions: PlatformTransactionsPage,
  "Payment gateway": PaymentGatewayPage,
  "AI assistant": AiAssistantPage,
  Notifications: PlatformNotificationsPage,
  Backups: BackupsPage,
  "Audit log": AuditLogPage,
  "System settings": SystemSettingsPage,
};
