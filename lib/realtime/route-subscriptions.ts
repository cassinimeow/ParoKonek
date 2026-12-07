import { isStaffOrAdminRole } from "@/lib/utils/roles";
import type { UserRole } from "@/types/database";

export type RealtimeTableName =
  | "announcements"
  | "audit_logs"
  | "closed_dates"
  | "mass_intention_items"
  | "mass_schedules"
  | "notifications"
  | "office_hours"
  | "profiles"
  | "queue_display_entries"
  | "request_documents"
  | "service_requests"
  | "service_settings"
  | "tickets";

export interface RealtimeTableSubscription {
  table: RealtimeTableName;
  filter?: string;
}

export interface RouteRealtimeConfig {
  channelName: string;
  subscriptions: RealtimeTableSubscription[];
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function normalizePathname(pathname: string): string {
  if (pathname.length > 1 && pathname.endsWith("/")) {
    return pathname.slice(0, -1);
  }
  return pathname;
}

/**
 * Maps the current App Router pathname and signed-in identity to the exact
 * Supabase Realtime table subscriptions that keep that screen fresh without
 * triggering noisy refreshes on unrelated forms.
 */
export function getRouteRealtimeConfig({
  pathname,
  userId,
  userRole,
}: {
  pathname: string;
  userId: string | null;
  userRole: UserRole | null;
}): RouteRealtimeConfig | null {
  const normalizedPath = normalizePathname(pathname);

  if (normalizedPath === "/" || normalizedPath === "/announcements") {
    return {
      channelName: `parokonek-public-${normalizedPath === "/" ? "home" : "announcements"}`,
      subscriptions: [{ table: "announcements" }],
    };
  }

  if (normalizedPath === "/schedules") {
    return {
      channelName: "parokonek-public-schedules",
      subscriptions: [
        { table: "mass_schedules" },
        { table: "office_hours" },
        { table: "closed_dates" },
      ],
    };
  }

  if (normalizedPath === "/queue-display") {
    return {
      channelName: "parokonek-public-queue-display",
      subscriptions: [{ table: "queue_display_entries" }],
    };
  }

  if (!userId) {
    return null;
  }

  const isStaff = isStaffOrAdminRole(userRole);

  if (normalizedPath === "/home") {
    return {
      channelName: `parokonek-home-${userId}`,
      subscriptions: [
        { table: "service_requests", filter: `user_id=eq.${userId}` },
        { table: "tickets" },
        { table: "announcements" },
        { table: "profiles", filter: `id=eq.${userId}` },
      ],
    };
  }

  if (normalizedPath === "/ticket") {
    return {
      channelName: `parokonek-ticket-${userId}`,
      subscriptions: [
        { table: "service_requests", filter: `user_id=eq.${userId}` },
        { table: "mass_intention_items" },
        { table: "tickets" },
        { table: "request_documents" },
      ],
    };
  }

  if (normalizedPath === "/services") {
    return {
      channelName: `parokonek-services-${userId}`,
      subscriptions: [
        { table: "service_requests", filter: `user_id=eq.${userId}` },
        { table: "service_settings" },
      ],
    };
  }

  if (normalizedPath === "/services/mass-intention") {
    return {
      channelName: `parokonek-mass-intention-${userId}`,
      subscriptions: [
        { table: "service_requests", filter: `user_id=eq.${userId}` },
        { table: "service_settings" },
        { table: "mass_schedules" },
        { table: "closed_dates" },
      ],
    };
  }

  if (normalizedPath.startsWith("/services/")) {
    const slug = normalizedPath.slice("/services/".length);
    return {
      channelName: `parokonek-service-${slug}-${userId}`,
      subscriptions: [
        { table: "service_requests", filter: `user_id=eq.${userId}` },
        { table: "service_settings" },
        { table: "closed_dates" },
      ],
    };
  }

  if (normalizedPath === "/profile") {
    return {
      channelName: `parokonek-profile-${userId}`,
      subscriptions: [{ table: "profiles", filter: `id=eq.${userId}` }],
    };
  }

  if (!isStaff) {
    return null;
  }

  if (normalizedPath.startsWith("/staff/requests/")) {
    const requestId = normalizedPath.slice("/staff/requests/".length);
    if (UUID_REGEX.test(requestId)) {
      return {
        channelName: `parokonek-staff-request-${requestId}`,
        subscriptions: [
          { table: "service_requests", filter: `id=eq.${requestId}` },
          { table: "mass_intention_items", filter: `request_id=eq.${requestId}` },
          { table: "tickets", filter: `request_id=eq.${requestId}` },
          { table: "request_documents", filter: `request_id=eq.${requestId}` },
          { table: "audit_logs", filter: `entity_id=eq.${requestId}` },
          { table: "service_settings" },
          { table: "office_hours" },
          { table: "closed_dates" },
        ],
      };
    }
  }

  const staffRouteTableMap: Record<string, RouteRealtimeConfig> = {
    "/staff": {
      channelName: "parokonek-staff-dashboard",
      subscriptions: [
        { table: "service_requests" },
        { table: "mass_intention_items" },
        { table: "tickets" },
        { table: "profiles" },
      ],
    },
    "/staff/requests": {
      channelName: "parokonek-staff-requests",
      subscriptions: [
        { table: "service_requests" },
        { table: "mass_intention_items" },
        { table: "tickets" },
        { table: "mass_schedules" },
        { table: "profiles" },
      ],
    },
    "/staff/scanner": {
      channelName: "parokonek-staff-scanner",
      subscriptions: [{ table: "tickets" }, { table: "service_requests" }],
    },
    "/staff/announcements": {
      channelName: "parokonek-staff-announcements",
      subscriptions: [{ table: "announcements" }, { table: "profiles" }],
    },
    "/staff/schedules": {
      channelName: "parokonek-staff-schedules",
      subscriptions: [
        { table: "mass_schedules" },
        { table: "office_hours" },
        { table: "closed_dates" },
        { table: "service_settings" },
      ],
    },
    "/staff/users": {
      channelName: "parokonek-staff-users",
      subscriptions: [{ table: "profiles" }],
    },
    "/staff/reports": {
      channelName: "parokonek-staff-reports",
      subscriptions: [{ table: "service_requests" }, { table: "tickets" }],
    },
    "/staff/audit-logs": {
      channelName: "parokonek-staff-audit-logs",
      subscriptions: [
        { table: "audit_logs" },
        { table: "service_requests" },
        { table: "profiles" },
      ],
    },
  };

  return staffRouteTableMap[normalizedPath] ?? null;
}
