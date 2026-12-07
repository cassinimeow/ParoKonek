"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import {
  Bell,
  CheckCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Inbox,
  Loader2,
  RotateCcw,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import {
  clearAllNotificationsAction,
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
import { DEFAULT_PAGE_SIZE, paginateItems } from "@/lib/utils/pagination";
import { isStaffOrAdminRole } from "@/lib/utils/roles";
import { resolveSafeInternalPath } from "@/lib/utils/safe-redirect";
import type { NotificationType, UserRole } from "@/types/database";

const MAX_CLIENT_NOTIFICATIONS = 50;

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
  archived_at?: string | null;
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

function mapRealtimeRow(raw: NotificationRowPayload): {
  item: NotificationItem | null;
  isArchived: boolean;
} {
  if (!raw.id || !raw.user_id || !raw.type || !raw.title || !raw.message || !raw.href) {
    return { item: null, isArchived: false };
  }
  return {
    isArchived: Boolean(raw.archived_at),
    item: {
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
    },
  };
}

let nextNotifChannelSeq = 0;

/**
 * Real-time role-aware Notification Bell disclosure + portal-positioned panel
 * with 5-per-page pagination and RA 10173-safe Clear All archiving.
 */
export function NotificationBell({
  userId,
  userRole,
}: {
  userId: string;
  userRole: UserRole;
}): React.ReactElement {
  const router = useRouter();
  const panelId = React.useId();
  const buttonRef = React.useRef<HTMLButtonElement | null>(null);
  const panelRef = React.useRef<HTMLDivElement | null>(null);

  const [mounted, setMounted] = React.useState(false);
  const [isOpen, setIsOpen] = React.useState(false);
  const [panelStyle, setPanelStyle] = React.useState<React.CSSProperties>({});

  const [items, setItems] = React.useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = React.useState(0);
  const [currentPage, setCurrentPage] = React.useState(1);
  const [isLoading, setIsLoading] = React.useState(true);
  const [isMarkingAll, setIsMarkingAll] = React.useState(false);
  const [isClearingAll, setIsClearingAll] = React.useState(false);
  const [confirmingClear, setConfirmingClear] = React.useState(false);
  const [actionError, setActionError] = React.useState<string | null>(null);
  const [liveAnnouncement, setLiveAnnouncement] = React.useState("");

  const fallbackPath = isStaffOrAdminRole(userRole)
    ? "/staff/requests"
    : "/ticket";

  React.useEffect(() => {
    setMounted(true);
  }, []);

  // 1. Load initial active notifications asynchronously (zero SSR blocking)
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

  // 2. Subscribe to real-time notification inserts & read/archive updates for `userId`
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
            const { item: incoming, isArchived } = mapRealtimeRow(
              payload.new as NotificationRowPayload
            );
            if (!incoming || isArchived) return;

            setItems((prev) => {
              if (prev.some((existing) => existing.id === incoming.id)) {
                return prev;
              }
              return [incoming, ...prev].slice(0, MAX_CLIENT_NOTIFICATIONS);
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
            const { item: updated, isArchived } = mapRealtimeRow(
              payload.new as NotificationRowPayload
            );
            if (!updated) return;

            setItems((prev) => {
              const existing = prev.find((row) => row.id === updated.id);
              if (existing && !existing.isRead && (updated.isRead || isArchived)) {
                setUnreadCount((cnt) => Math.max(0, cnt - 1));
              }
              if (isArchived) {
                return prev.filter((row) => row.id !== updated.id);
              }
              return prev.map((row) => (row.id === updated.id ? updated : row));
            });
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

  const updatePanelPosition = React.useCallback(() => {
    const btn = buttonRef.current;
    if (!btn || typeof window === "undefined") return;

    const btnRect = btn.getBoundingClientRect();
    const headerRect = btn.closest("header")?.getBoundingClientRect();
    const anchorBottom = Math.max(btnRect.bottom, headerRect?.bottom ?? btnRect.bottom);
    const top = Math.max(12, Math.round(anchorBottom + 8));

    if (window.innerWidth < 640) {
      setPanelStyle({
        position: "fixed",
        top: `${top}px`,
        left: "0.75rem",
        right: "0.75rem",
        maxWidth: "28rem",
        marginInline: "auto",
      });
      return;
    }

    const right = Math.max(12, Math.round(window.innerWidth - btnRect.right));
    setPanelStyle({
      position: "fixed",
      top: `${Math.round(btnRect.bottom + 8)}px`,
      right: `${right}px`,
      width: "min(calc(100vw - 1.5rem), 23rem)",
    });
  }, []);

  React.useLayoutEffect(() => {
    if (!isOpen) return;
    updatePanelPosition();

    const handleResize = () => updatePanelPosition();
    window.addEventListener("resize", handleResize);
    window.addEventListener("scroll", handleResize, { passive: true });
    return () => {
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("scroll", handleResize);
    };
  }, [isOpen, updatePanelPosition]);

  // Dismiss cleanly on outside pointerdown or Escape while never racing the bell button click
  React.useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (panelRef.current?.contains(target)) return;
      if (buttonRef.current?.contains(target)) return;
      setIsOpen(false);
      setConfirmingClear(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
        setConfirmingClear(false);
        buttonRef.current?.focus();
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  const pageSlice = React.useMemo(
    () => paginateItems(items, currentPage, DEFAULT_PAGE_SIZE),
    [items, currentPage]
  );

  React.useEffect(() => {
    if (pageSlice.currentPage !== currentPage) {
      setCurrentPage(pageSlice.currentPage);
    }
  }, [pageSlice.currentPage, currentPage]);

  const closePanel = () => {
    setIsOpen(false);
    setConfirmingClear(false);
    setActionError(null);
  };

  const togglePanel = () => {
    setIsOpen((prev) => {
      const next = !prev;
      if (next) {
        setConfirmingClear(false);
        setActionError(null);
      }
      return next;
    });
  };

  const handleOpenNotification = async (item: NotificationItem) => {
    closePanel();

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
    if (isMarkingAll || isClearingAll || unreadCount === 0) return;
    setActionError(null);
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
      setActionError(res.message ?? "Could not mark notifications as read.");
    }
  };

  const handleClearAll = async () => {
    if (isClearingAll || isMarkingAll || items.length === 0) return;
    setActionError(null);
    setIsClearingAll(true);
    const prevItems = items;
    const prevUnread = unreadCount;
    const prevPage = currentPage;

    setItems([]);
    setUnreadCount(0);
    setCurrentPage(1);
    setConfirmingClear(false);

    const res = await clearAllNotificationsAction();
    setIsClearingAll(false);

    if (!res.success) {
      setItems(prevItems);
      setUnreadCount(prevUnread);
      setCurrentPage(prevPage);
      setActionError(res.message ?? "Could not clear notifications right now.");
      return;
    }

    setLiveAnnouncement("All notifications cleared.");
  };

  const badgeLabel = formatUnreadBadgeCount(unreadCount);

  return (
    <>
      <span className="sr-only" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </span>

      <button
        ref={buttonRef}
        type="button"
        onClick={togglePanel}
        aria-expanded={isOpen}
        aria-controls={panelId}
        aria-label={
          unreadCount > 0
            ? `Notifications (${unreadCount} unread)`
            : "Notifications"
        }
        data-testid="notification-bell-button"
        className={`relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
          isOpen
            ? "border-primary/40 bg-accent text-accent-foreground"
            : "border-border bg-card text-foreground hover:bg-accent hover:text-accent-foreground"
        }`}
      >
        <Bell className="h-4 w-4" aria-hidden="true" />
        {unreadCount > 0 && (
          <span
            data-testid="notification-unread-badge"
            className="absolute -right-1.5 -top-1.5 inline-flex min-w-5 items-center justify-center rounded-full bg-brand px-1.5 py-0.5 text-xs font-bold leading-none text-brand-foreground"
          >
            {badgeLabel}
          </span>
        )}
      </button>

      {mounted &&
        isOpen &&
        createPortal(
          <div
            ref={panelRef}
            id={panelId}
            role="region"
            aria-label="Notifications"
            data-testid="notification-popover"
            style={panelStyle}
            className="pk-popover-in z-50 overflow-hidden rounded-2xl border border-border bg-card text-card-foreground shadow-xl"
          >
            {/* Header & Quick Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/40 px-4 py-3">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-foreground">Notifications</h2>
                {unreadCount > 0 && (
                  <span className="rounded-md bg-primary/15 px-2 py-0.5 text-xs font-semibold text-primary">
                    {unreadCount} new
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1">
                {unreadCount > 0 && !confirmingClear && (
                  <button
                    type="button"
                    disabled={isMarkingAll || isClearingAll}
                    onClick={() => void handleMarkAllRead()}
                    data-testid="notification-mark-all-button"
                    className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-semibold text-primary transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
                  >
                    {isMarkingAll ? (
                      <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                    ) : (
                      <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>Mark read</span>
                  </button>
                )}

                {items.length > 0 &&
                  (confirmingClear ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={isClearingAll}
                        onClick={() => void handleClearAll()}
                        data-testid="notification-clear-confirm-button"
                        className="inline-flex h-7 items-center gap-1 rounded-md bg-destructive px-2 text-xs font-semibold text-destructive-foreground transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
                      >
                        {isClearingAll ? (
                          <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                        ) : (
                          <span>Confirm clear</span>
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={isClearingAll}
                        onClick={() => setConfirmingClear(false)}
                        className="inline-flex h-7 items-center rounded-md border border-border bg-background px-2 text-xs font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={isClearingAll || isMarkingAll}
                      onClick={() => setConfirmingClear(true)}
                      data-testid="notification-clear-button"
                      className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-semibold text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Clear</span>
                    </button>
                  ))}

                <button
                  type="button"
                  onClick={closePanel}
                  aria-label="Close notifications"
                  data-testid="notification-close-button"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {actionError && (
              <div
                role="alert"
                className="border-b border-destructive/25 bg-destructive/10 px-4 py-2 text-xs font-medium text-destructive"
              >
                {actionError}
              </div>
            )}

            {/* Notification List (5 per page) */}
            <div className="max-h-[min(60vh,26rem)] overflow-y-auto overscroll-contain">
              {isLoading ? (
                <div className="flex items-center justify-center gap-2 p-6 text-xs text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin text-primary" aria-hidden="true" />
                  <span>Loading notifications...</span>
                </div>
              ) : pageSlice.items.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-2 p-8 text-center">
                  <Inbox className="h-7 w-7 text-muted-foreground" aria-hidden="true" />
                  <p className="text-xs font-semibold text-foreground">
                    You&apos;re all caught up
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {isStaffOrAdminRole(userRole)
                      ? "New parish requests and resubmissions will appear here right away."
                      : "Updates when your request is submitted, returned, approved, or completed appear here."}
                  </p>
                </div>
              ) : (
                <ul
                  data-testid="notification-items-list"
                  className="divide-y divide-border"
                >
                  {pageSlice.items.map((item) => (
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
                            <span className="shrink-0 text-xs text-muted-foreground">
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

            {/* Compact 5-Per-Page Pagination Footer */}
            {pageSlice.totalItems > DEFAULT_PAGE_SIZE && (
              <nav
                aria-label="Notifications pagination"
                data-testid="notification-pagination"
                className="flex items-center justify-between gap-2 border-t border-border bg-muted/30 px-4 py-2.5 text-xs"
              >
                <span className="text-muted-foreground">
                  Showing {pageSlice.startIndex}&ndash;{pageSlice.endIndex} of{" "}
                  {pageSlice.totalItems}
                </span>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={pageSlice.currentPage <= 1}
                    onClick={() =>
                      setCurrentPage((prev) => Math.max(1, prev - 1))
                    }
                    aria-label="Previous notifications page"
                    data-testid="notification-prev-page"
                    className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-card px-2 font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-45"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Prev</span>
                  </button>

                  <span className="px-1 font-semibold tabular-nums text-foreground">
                    {pageSlice.currentPage} / {pageSlice.totalPages}
                  </span>

                  <button
                    type="button"
                    disabled={pageSlice.currentPage >= pageSlice.totalPages}
                    onClick={() =>
                      setCurrentPage((prev) =>
                        Math.min(pageSlice.totalPages, prev + 1)
                      )
                    }
                    aria-label="Next notifications page"
                    data-testid="notification-next-page"
                    className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-card px-2 font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-45"
                  >
                    <span>Next</span>
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </nav>
            )}
          </div>,
          document.body
        )}
    </>
  );
}
