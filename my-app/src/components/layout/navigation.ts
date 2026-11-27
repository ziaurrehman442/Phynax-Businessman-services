import {
  Bell,
  Globe2,
  Bot,
  Building2,
  CalendarDays,
  ChartNoAxesCombined,
  CircleUserRound,
  DatabaseBackup,
  FileText,
  Headphones,
  LayoutDashboard,
  MessageCircle,
  PackageSearch,
  ReceiptText,
  Settings,
  ShieldCheck,
  Users,
  UsersRound,
  WalletCards,
  WandSparkles,
  MessageSquareMore,
} from "lucide-react";
import type { AuthResponse } from "../../api";
export type Role = AuthResponse["user"]["role"];
export type NavItem = {
  label: string;
  icon: typeof LayoutDashboard;
  badge?: number | string;
};
export type NavGroup = { label?: string; items: NavItem[] };
export const roleLabels: Record<Role, string> = {
  user: "Customer",
  agent: "Agent",
  admin: "Company admin",
  accountant: "Accountant",
  super_admin: "Super admin",
};
export const navigation: Record<Role, NavGroup[]> = {
  user: [
    { items: [{ label: "Dashboard", icon: LayoutDashboard }] },
    {
      label: "MY ACCOUNT",
      items: [
        { label: "Our services", icon: PackageSearch },
        { label: "My applications", icon: ReceiptText },
        { label: "Assigned agents", icon: Headphones },
        { label: "Documents", icon: FileText },
        { label: "Family & staff", icon: UsersRound },
      ],
    },
    {label:"SERVICES",items:[{label:"Domains & hosting",icon:Globe2,badge:"UpMind"},{label:"Build Your Website",icon:WandSparkles,badge:"AI"},{label:"AI Agent",icon:Bot}]},
    {
      label: "COMMUNICATION",
      items: [
        { label: "Messages", icon: MessageCircle },
        { label: "Meetings", icon: CalendarDays },
        { label: "AI chat", icon: Bot },
      ],
    },
    {
      label: "ACTIVITY",
      items: [
        { label: "Wallet", icon: WalletCards },
        { label: "Settings", icon: Settings },
      ],
    },
  ],
  agent: [
    { items: [{ label: "Dashboard", icon: LayoutDashboard }] },
    {
      label: "WORKSPACE",
      items: [
        { label: "My clients", icon: Users },
        { label: "Referral commissions", icon: WalletCards },
        { label: "Applications", icon: PackageSearch },
        { label: "Documents", icon: FileText },
      ],
    },
    {
      label: "COMMUNICATION",
      items: [
        { label: "Messages", icon: MessageCircle },
        { label: "Meetings", icon: CalendarDays },
        { label: "AI chat", icon: Bot },
        { label: "WhatsApp", icon: MessageSquareMore },
      ],
    },
    {
      label: "ACCOUNT",
      items: [
        { label: "Transactions", icon: ReceiptText },
        { label: "Settings", icon: Settings },
      ],
    },
  ],
  admin: [
    { items: [{ label: "Dashboard", icon: LayoutDashboard }] },
    {
      label: "MANAGE",
      items: [
        { label: "Customers", icon: Users },
        { label: "Agents", icon: Headphones },
        { label: "Accountants", icon: ReceiptText },
        { label: "Services", icon: WandSparkles },
        { label: "Documents", icon: FileText },
      ],
    },
    {
      label: "COMMUNICATION",
      items: [
        { label: "Messages", icon: MessageCircle },
        { label: "Meetings", icon: CalendarDays },
        { label: "AI chat", icon: Bot },
        { label: "WhatsApp", icon: MessageSquareMore },
      ],
    },
    {
      label: "OPERATIONS",
      items: [
        { label: "Applications", icon: PackageSearch },
        { label: "Transactions", icon: ReceiptText },
        { label: "Settings", icon: Settings },
      ],
    },
  ],
  accountant: [
    { items: [{ label: "Dashboard", icon: LayoutDashboard }] },
    { label: "FINANCE", items: [{ label: "Settlements", icon: ReceiptText },{ label: "Transactions", icon: WalletCards }] },
    { label: "ACCOUNT", items: [{ label: "Settings", icon: Settings }] },
  ],
  super_admin: [
    { items: [{ label: "Dashboard", icon: LayoutDashboard }] },
    {
      label: "PLATFORM",
      items: [
        { label: "Companies", icon: Building2 },
        { label: "Hosting providers", icon: Globe2 },
        { label: "All customers", icon: Users },
        { label: "All agents", icon: Headphones },
        { label: "Administrators", icon: ShieldCheck },
        { label: "Services", icon: WandSparkles },
        { label: "Document types", icon: FileText },
      ],
    },
    {
      label: "FINANCE",
      items: [
        { label: "Accountants & settlements", icon: ReceiptText },
        { label: "Analytics", icon: ChartNoAxesCombined },
        { label: "Wallet", icon: WalletCards },
        { label: "Transactions", icon: ReceiptText },
        { label: "Payment gateway", icon: Settings },
      ],
    },
    {
      label: "COMMUNICATION",
      items: [
        { label: "Messages", icon: MessageCircle },
        { label: "Meetings", icon: CalendarDays },
        { label: "AI chat", icon: Bot },
        { label: "WhatsApp", icon: MessageSquareMore },
      ],
    },
    {
      label: "CONTROL",
      items: [
        { label: "AI assistant", icon: MessageCircle },
        { label: "Notifications", icon: Bell },
        { label: "Backups", icon: DatabaseBackup },
        { label: "Audit log", icon: FileText },
        { label: "System settings", icon: Settings },
      ],
    },
  ],
};
export const roleIcon: Record<Role, typeof LayoutDashboard> = {
  user: CircleUserRound,
  agent: Headphones,
  admin: Building2,
  accountant: ReceiptText,
  super_admin: ShieldCheck,
};
