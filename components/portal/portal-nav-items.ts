import { LayoutDashboard, FilePlus2, Ticket, User } from "lucide-react";

export const PARISHIONER_NAV_ITEMS = [
  { href: "/home", label: "Dashboard", icon: LayoutDashboard },
  { href: "/services", label: "Services", icon: FilePlus2 },
  { href: "/ticket", label: "My Ticket", icon: Ticket },
  { href: "/profile", label: "Profile", icon: User },
] as const;

export const STAFF_NAV_ITEMS = [
  { href: "/staff", label: "Dashboard", icon: LayoutDashboard },
] as const;

