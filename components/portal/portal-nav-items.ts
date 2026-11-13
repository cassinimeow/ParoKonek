import {
  LayoutDashboard,
  FilePlus2,
  Ticket,
  User,
  ClipboardList,
  ScanQrCode,
  ScrollText,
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
] as const;

export const ADMIN_NAV_ITEMS = [
  ...STAFF_NAV_ITEMS,
  {
    href: "/staff/audit-logs",
    label: "Audit Logs",
    icon: ScrollText,
    exact: false,
  },
] as const;

export function getPortalNavItems(role?: UserRole | null) {
  if (role === "admin") return ADMIN_NAV_ITEMS;
  if (role === "staff") return STAFF_NAV_ITEMS;
  return PARISHIONER_NAV_ITEMS;
}
