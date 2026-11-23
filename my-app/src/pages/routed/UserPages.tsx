import { CustomerContent } from "../customer/CustomerApp";
import type { PageRegistry, RoutedPageProps } from "./types";

function customerPage(page: string) {
  return function CustomerPage({ user, navigate }: RoutedPageProps) {
    return <CustomerContent user={user} page={page} navigate={navigate} />;
  };
}

export const UserDashboardPage = customerPage("Dashboard");
export const UserServicesPage = customerPage("Our services");
export const UserApplicationsPage = customerPage("My applications");
export const UserAgentsPage = customerPage("Assigned agents");
export const UserDocumentsPage = customerPage("Documents");
export const UserFamilyStaffPage = customerPage("Family & staff");
export const UserWalletPage = customerPage("Wallet");
export const UserSettingsPage = customerPage("Settings");
export const UserRequestServicePage = customerPage("Request service");

export const userPages: PageRegistry = {
  Dashboard: UserDashboardPage,
  "Our services": UserServicesPage,
  "My applications": UserApplicationsPage,
  "Assigned agents": UserAgentsPage,
  Documents: UserDocumentsPage,
  "Family & staff": UserFamilyStaffPage,
  Wallet: UserWalletPage,
  Settings: UserSettingsPage,
  "Request service": UserRequestServicePage,
};
