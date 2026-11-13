import {
  BarChart3,
  CalendarCog,
  ClipboardList,
  FilePlus2,
  LayoutDashboard,
  Megaphone,
  ScanQrCode,
  ScrollText,
  Ticket,
  User,
  Users,
} from "lucide-react";
import type { UserRole } from "@/types/database";

export const PARISHIONER_NAV_ITEMS = [
  { href: "/home", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { href: "/services", label: "Services", icon: FilePlus2, exact: false },
  { href: "/ticket", label: "My Ticket", icon: Ticket, exact: false },
  { href: "/profile", label: "Profile", icon: User, exact: false },
] as const;

export const STAFF_NAV_ITEMS = [
  { href: "/staff", label: "Dashboard", icon: LayoutDashboard, exact: true },
  {
    href: "/staff/requests",
    label: "Review Queue",
    icon: ClipboardList,
    exact: false,
  },
  {
    href: "/staff/scanner",
    label: "QR Scanner",
    icon: ScanQrCode,
    exact: false,
  },
  {
    href: "/staff/announcements",
    label: "Announcements",
    icon: Megaphone,
    exact: false,
  },
] as const;

export const ADMIN_ONLY_NAV_ITEMS = [
  {
    href: "/staff/schedules",
    label: "Schedules",
    icon: CalendarCog,
    exact: false,
  },
  {
    href: "/staff/reports",
    label: "Reports",
    icon: BarChart3,
    exact: false,
  },
  {
    href: "/staff/users",
    label: "Users",
    icon: Users,
    exact: false,
  },
  {
    href: "/staff/audit-logs",
    label: "Audit Logs",
    icon: ScrollText,
    exact: false,
  },
] as const;

export const ADMIN_NAV_ITEMS = [
  ...STAFF_NAV_ITEMS,
  ...ADMIN_ONLY_NAV_ITEMS,
] as const;

export function getPortalNavItems(role?: UserRole | null) {
  if (role === "admin") return ADMIN_NAV_ITEMS;
  if (role === "staff") return STAFF_NAV_ITEMS;
  return PARISHIONER_NAV_ITEMS;
}

export function getHeaderPortalNavItems(role?: UserRole | null) {
  if (role === "admin" || role === "staff") return STAFF_NAV_ITEMS;
  return PARISHIONER_NAV_ITEMS;
}
