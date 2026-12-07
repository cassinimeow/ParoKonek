import {
  BarChart3,
  CalendarCog,
  CalendarDays,
  ClipboardList,
  FilePlus2,
  Home,
  LayoutDashboard,
  Megaphone,
  ScanQrCode,
  ScrollText,
  Ticket,
  User,
  Users,
} from "lucide-react";
import { isAdminRole, isStaffOrAdminRole } from "@/lib/utils/roles";
import type { UserRole } from "@/types/database";

export { isAdminRole, isStaffOrAdminRole, isSuperAdminRole } from "@/lib/utils/roles";

export const PARISH_PAGE_LINKS = [
  {
    href: "/",
    matchPrefix: null,
    label: "Home",
    icon: Home,
    staffVisible: false,
  },
  {
    href: "/announcements?from=dashboard",
    matchPrefix: "/announcements",
    label: "Announcements",
    icon: Megaphone,
    staffVisible: true,
  },
  {
    href: "/schedules?from=dashboard",
    matchPrefix: "/schedules",
    label: "Schedules",
    icon: CalendarDays,
    staffVisible: true,
  },
] as const;

export function getParishPageLinks(role?: UserRole | null) {
  return isStaffOrAdminRole(role)
    ? PARISH_PAGE_LINKS.filter((item) => item.staffVisible)
    : PARISH_PAGE_LINKS;
}

export function resolvePublicPagePortalState(
  role?: UserRole | null,
  fromParam?: string
): {
  inPortal: boolean;
  backHref: string;
  backLabel: string;
} {
  const staffOrAdmin = isStaffOrAdminRole(role);
  const inPortal = Boolean(role && (staffOrAdmin || fromParam === "dashboard"));
  return {
    inPortal,
    backHref: inPortal ? (staffOrAdmin ? "/staff" : "/home") : "/",
    backLabel: inPortal ? "Back to Dashboard" : "Back to Home",
  };
}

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
  {
    href: "/profile",
    label: "Profile",
    icon: User,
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
  if (isAdminRole(role)) return ADMIN_NAV_ITEMS;
  if (role === "staff") return STAFF_NAV_ITEMS;
  return PARISHIONER_NAV_ITEMS;
}

export function getHeaderPortalNavItems(role?: UserRole | null) {
  if (isStaffOrAdminRole(role)) return STAFF_NAV_ITEMS;
  return PARISHIONER_NAV_ITEMS;
}
