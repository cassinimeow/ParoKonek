import type { UserRole } from "@/types/database";

export const ADMIN_ROLES: readonly UserRole[] = ["admin", "super_admin"];

export const STAFF_AND_ADMIN_ROLES: readonly UserRole[] = [
  "staff",
  "admin",
  "super_admin",
];

export function isSuperAdminRole(role?: UserRole | null): boolean {
  return role === "super_admin";
}

export function isAdminRole(role?: UserRole | null): boolean {
  return role === "admin" || role === "super_admin";
}

export function isStaffOrAdminRole(role?: UserRole | null): boolean {
  return role === "staff" || role === "admin" || role === "super_admin";
}

export function formatUserRoleLabel(role: UserRole): string {
  switch (role) {
    case "super_admin":
      return "Super Admin";
    case "admin":
      return "Administrator";
    case "staff":
      return "Parish Staff";
    case "parishioner":
      return "Parishioner";
  }
}
