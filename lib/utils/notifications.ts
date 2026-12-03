import type { NotificationType } from "@/types/database";

export interface NotificationItem {
  id: string;
  userId: string;
  type: NotificationType;
  title: string;
  message: string;
  href: string;
  requestId: string | null;
  isRead: boolean;
  readAt: string | null;
  createdAt: string;
}

export type NotificationTone = "primary" | "success" | "warning" | "destructive";

/**
 * Counts unread items in a notification list.
 */
export function countUnreadNotifications(
  items: readonly NotificationItem[]
): number {
  let unread = 0;
  for (const item of items) {
    if (!item.isRead) unread += 1;
  }
  return unread;
}

/**
 * Formats unread bell badge text (`9+` when 10 or more).
 */
export function formatUnreadBadgeCount(count: number): string {
  if (count <= 0) return "";
  if (count > 9) return "9+";
  return String(count);
}

/**
 * Maps notification category to semantic UI tone (`primary`, `success`, `warning`, `destructive`).
 */
export function getNotificationTone(type: NotificationType): NotificationTone {
  switch (type) {
    case "request_approved":
    case "request_completed":
      return "success";
    case "request_returned":
    case "staff_request_resubmitted":
      return "warning";
    case "request_declined":
      return "destructive";
    case "request_submitted":
    case "staff_new_request":
    default:
      return "primary";
  }
}

/**
 * Formats compact relative timestamps (`Just now`, `5m ago`, `2h ago`) falling back
 * to Asia/Manila date/time for older notifications.
 */
export function formatRelativeNotificationTime(
  iso: string,
  nowMs: number = Date.now()
): string {
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return "";

  const diffSeconds = Math.max(0, Math.floor((nowMs - parsed) / 1000));
  if (diffSeconds < 45) return "Just now";
  if (diffSeconds < 3600) return `${Math.floor(diffSeconds / 60)}m ago`;
  if (diffSeconds < 86400) return `${Math.floor(diffSeconds / 3600)}h ago`;

  return new Intl.DateTimeFormat("en-PH", {
    timeZone: "Asia/Manila",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(new Date(parsed));
}
