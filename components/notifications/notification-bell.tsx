"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Bell,
  CheckCheck,
  CheckCircle2,
  ClipboardList,
  Inbox,
  Loader2,
  RotateCcw,
  XCircle,
} from "lucide-react";
import {
  fetchRecentNotificationsAction,
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "@/lib/actions/notifications";
import { createClient } from "@/lib/supabase/client";
import {
  formatRelativeNotificationTime,
  formatUnreadBadgeCount,
  getNotificationTone,
  type NotificationItem,
  type NotificationTone,
} from "@/lib/utils/notifications";
import { resolveSafeInternalPath } from "@/lib/utils/safe-redirect";
import type { NotificationType, UserRole } from "@/types/database";

interface NotificationRowPayload {
  id?: string;
  user_id?: string;
  type?: NotificationType;
  title?: string;
  message?: string;
  href?: string;
  request_id?: string | null;
  is_read?: boolean;
  read_at?: string | null;
  created_at?: string;
}

const TONE_ICON_STYLES: Record<NotificationTone, string> = {
  primary: "bg-primary/10 text-primary",
  success: "bg-success/15 text-success",
  warning: "bg-warning/15 text-warning",
  destructive: "bg-destructive/15 text-destructive",
};

function NotificationTypeIcon({
  type,
}: {
  type: NotificationType;
}): React.ReactElement {
  const tone = getNotificationTone(type);
  const iconClass = "h-4 w-4 shrink-0";

  let iconEl: React.ReactElement;
  switch (type) {
    case "request_approved":
    case "request_completed":
      iconEl = <CheckCircle2 className={iconClass} aria-hidden="true" />;
      break;
    case "request_returned":
    case "staff_request_resubmitted":
      iconEl = <RotateCcw className={iconClass} aria-hidden="true" />;
      break;
    case "request_declined":
      iconEl = <XCircle className={iconClass} aria-hidden="true" />;
      break;
    case "staff_new_request":
    case "request_submitted":
    default:
      iconEl = <ClipboardList className={iconClass} aria-hidden="true" />;
      break;
  }

  return (
    <span
      className={`mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${TONE_ICON_STYLES[tone]}`}
    >
      {iconEl}
    </span>
  );
}

function mapRealtimeRow(raw: NotificationRowPayload): NotificationItem | null {
  if (!raw.id || !raw.user_id || !raw.type || !raw.title || !raw.message || !raw.href) {
    return null;
  }
  return {
    id: raw.id,
    userId: raw.user_id,
    type: raw.type,
    title: raw.title,
    message: raw.message,
    href: raw.href,
    requestId: raw.request_id ?? null,
    isRead: Boolean(raw.is_read),
    readAt: raw.read_at ?? null,
    createdAt: raw.created_at ?? new Date().toISOString(),
  };
}

let nextNotifChannelSeq = 0;

/**
 * Real-time role-aware Notification Bell button + native `[popover="auto"]` panel
 * rendered inside `<PublicHeader />` strictly for authenticated users.
 */
export function NotificationBell({
  userId,
  userRole,
}: {
  userId: string;
  userRole: UserRole;
}): React.ReactElement {
  const router = useRouter();
  const popoverId = React.useId();
  const popoverRef = React.useRef<HTMLDivElement | null>(null);

  const [items, setItems] = React.useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = React.useState(0);
  const [isLoading, setIsLoading] = React.useState(true);
  const [isMarkingAll, setIsMarkingAll] = React.useState(false);
  const [liveAnnouncement, setLiveAnnouncement] = React.useState("");

  const fallbackPath =
    userRole === "staff" || userRole === "admin" ? "/staff/requests" : "/ticket";

  // 1. Load initial notifications asynchronously (zero SSR delay)
  React.useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    void fetchRecentNotificationsAction().then((res) => {
      if (cancelled) return;
      if (res.success) {
        setItems(res.items);
        setUnreadCount(res.unreadCount);
      }
      setIsLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  // 2. Subscribe to real-time notification inserts & read updates for `userId`
  React.useEffect(() => {
    let supabase: ReturnType<typeof createClient>;
    try {
      supabase = createClient();
    } catch {
      return;
    }

    let isMounted = true;
    let activeChannel: ReturnType<typeof supabase.channel> | null = null;

    const setupRealtime = async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!isMounted || !session?.access_token) return;

      const expiresAtMs =
        typeof session.expires_at === "number" ? session.expires_at * 1000 : null;
      let token = session.access_token;
      if (expiresAtMs !== null && expiresAtMs <= Date.now() + 10_000) {
        const { data: refreshed } = await supabase.auth.refreshSession();
        if (refreshed.session?.access_token) {
          token = refreshed.session.access_token;
        }
      }
      if (!isMounted || !token) return;

      await supabase.realtime.setAuth(token);
      if (!isMounted) return;

      nextNotifChannelSeq += 1;
      const channel = supabase
        .channel(`parokonek-notifications-${userId}-${nextNotifChannelSeq}`)
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "notifications",
            filter: `user_id=eq.${userId}`,
          },
          (payload) => {
            if (!isMounted) return;
            const incoming = mapRealtimeRow(payload.new as NotificationRowPayload);
            if (!incoming) return;

            setItems((prev) => {
              if (prev.some((existing) => existing.id === incoming.id)) {
                return prev;
              }
              return [incoming, ...prev].slice(0, 20);
            });
            if (!incoming.isRead) {
              setUnreadCount((prev) => prev + 1);
            }
            setLiveAnnouncement(`${incoming.title}: ${incoming.message}`);
          }
        )
        .on(
          "postgres_changes",
          {
            event: "UPDATE",
            schema: "public",
            table: "notifications",
            filter: `user_id=eq.${userId}`,
          },
          (payload) => {
            if (!isMounted) return;
            const updated = mapRealtimeRow(payload.new as NotificationRowPayload);
            if (!updated) return;

            setItems((prev) =>
              prev.map((item) => (item.id === updated.id ? updated : item))
            );
          }
        )
        .subscribe();

      activeChannel = channel;
    };

    void setupRealtime();

    return () => {
      isMounted = false;
      if (activeChannel) {
        void supabase.removeChannel(activeChannel);
      }
    };
  }, [userId]);

  const hidePopoverPanel = () => {
    try {
      popoverRef.current?.hidePopover?.();
    } catch {
      // Ignore if already hidden or unsupported
    }
  };

  const handleOpenNotification = async (item: NotificationItem) => {
    hidePopoverPanel();

    if (!item.isRead) {
      setItems((prev) =>
        prev.map((row) =>
          row.id === item.id
            ? { ...row, isRead: true, readAt: new Date().toISOString() }
            : row
        )
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
      void markNotificationReadAction({ notificationId: item.id });
    }

    router.push(resolveSafeInternalPath(item.href, fallbackPath));
  };

  const handleMarkAllRead = async () => {
    if (isMarkingAll || unreadCount === 0) return;
    setIsMarkingAll(true);
    const prevItems = items;
    const prevUnread = unreadCount;
    const nowIso = new Date().toISOString();

    setItems((curr) =>
      curr.map((row) => (row.isRead ? row : { ...row, isRead: true, readAt: nowIso }))
    );
    setUnreadCount(0);

    const res = await markAllNotificationsReadAction();
    setIsMarkingAll(false);

    if (!res.success) {
      setItems(prevItems);
      setUnreadCount(prevUnread);
    }
  };

  const badgeLabel = formatUnreadBadgeCount(unreadCount);

  return (
    <>
      <span className="sr-only" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </span>

      <button
        type="button"
        {...({ popovertarget: popoverId } as Record<string, string>)}
        aria-label={
          unreadCount > 0
            ? `Notifications (${unreadCount} unread)`
            : "Notifications"
        }
        data-testid="notification-bell-button"
        className="relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-card text-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <Bell className="h-4 w-4" aria-hidden="true" />
        {unreadCount > 0 && (
          <span
            data-testid="notification-unread-badge"
            className="absolute -right-1 -top-1 inline-flex min-w-4.5 items-center justify-center rounded-full bg-primary px-1 py-0.5 text-[10px] font-bold leading-none text-primary-foreground shadow-xs"
          >
            {badgeLabel}
          </span>
        )}
      </button>

      <div
        ref={popoverRef}
        id={popoverId}
        {...({ popover: "auto" } as Record<string, string>)}
        aria-label="Notifications"
        data-testid="notification-popover"
        className="notification-popover z-50 w-[min(calc(100vw-1.5rem),23rem)] overflow-hidden rounded-2xl border border-border bg-card text-card-foreground shadow-xl"
      >
        <div className="flex items-center justify-between gap-2 border-b border-border bg-muted/40 px-4 py-3">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-bold text-foreground">Notifications</h2>
            {unreadCount > 0 && (
              <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[11px] font-semibold text-primary">
                {unreadCount} new
              </span>
            )}
          </div>

          {unreadCount > 0 && (
            <button
              type="button"
              disabled={isMarkingAll}
              onClick={() => void handleMarkAllRead()}
              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-primary transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
            >
              {isMarkingAll ? (
                <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
              ) : (
                <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>Mark all read</span>
            </button>
          )}
        </div>

        <div className="max-h-[min(65vh,24rem)] overflow-y-auto">
          {isLoading ? (
            <div className="flex items-center justify-center gap-2 p-6 text-xs text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
              <span>Loading notifications...</span>
            </div>
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 p-8 text-center">
              <Inbox className="h-7 w-7 text-muted-foreground" aria-hidden="true" />
              <p className="text-xs font-semibold text-foreground">
                You&apos;re all caught up
              </p>
              <p className="text-[11px] text-muted-foreground">
                {userRole === "staff" || userRole === "admin"
                  ? "New parish requests and resubmissions will appear here right away."
                  : "Updates when your request is submitted, returned, approved, or completed appear here."}
              </p>
            </div>
          ) : (
            <ul
              data-testid="notification-items-list"
              className="divide-y divide-border"
            >
              {items.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => void handleOpenNotification(item)}
                    className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-accent/50 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ring ${
                      item.isRead ? "bg-card" : "bg-primary/5"
                    }`}
                  >
                    <NotificationTypeIcon type={item.type} />
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs font-bold text-foreground">
                          {item.title}
                        </span>
                        <span className="shrink-0 text-[11px] text-muted-foreground">
                          {formatRelativeNotificationTime(item.createdAt)}
                        </span>
                      </div>
                      <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                        {item.message}
                      </p>
                    </div>
                    {!item.isRead && (
                      <span
                        className="mt-2 h-2 w-2 shrink-0 rounded-full bg-primary"
                        aria-label="Unread"
                      />
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </>
  );
}
