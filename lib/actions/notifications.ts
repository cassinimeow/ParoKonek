"use server";

import { createClient } from "@/lib/supabase/server";
import type { NotificationItem } from "@/lib/utils/notifications";
import {
  markNotificationReadSchema,
  type MarkNotificationReadInput,
} from "@/lib/validations/notifications";

const MAX_RECENT_NOTIFICATIONS = 50;

export interface FetchNotificationsResult {
  success: boolean;
  items: NotificationItem[];
  unreadCount: number;
}

export interface MarkNotificationsResult {
  success: boolean;
  message?: string;
}

function isMissingArchiveColumnError(error: {
  code?: string;
  message?: string;
} | null): boolean {
  if (!error) return false;
  return (
    error.code === "42703" ||
    Boolean(error.message?.toLowerCase().includes("archived_at"))
  );
}

/**
 * Loads up to 50 active (non-archived) notifications and the unread count
 * for the signed-in user. Falls back cleanly if `archived_at` migration has
 * not yet been applied.
 */
export async function fetchRecentNotificationsAction(): Promise<FetchNotificationsResult> {
  const supabase = await createClient();
  if (!supabase) {
    return { success: false, items: [], unreadCount: 0 };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, items: [], unreadCount: 0 };
  }

  try {
    let [listRes, countRes] = await Promise.all([
      supabase
        .from("notifications")
        .select(
          "id, user_id, type, title, message, href, request_id, is_read, read_at, created_at"
        )
        .eq("user_id", user.id)
        .is("archived_at", null)
        .order("created_at", { ascending: false })
        .limit(MAX_RECENT_NOTIFICATIONS),
      supabase
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id)
        .is("archived_at", null)
        .eq("is_read", false),
    ]);

    if (
      isMissingArchiveColumnError(listRes.error) ||
      isMissingArchiveColumnError(countRes.error)
    ) {
      [listRes, countRes] = await Promise.all([
        supabase
          .from("notifications")
          .select(
            "id, user_id, type, title, message, href, request_id, is_read, read_at, created_at"
          )
          .eq("user_id", user.id)
          .order("created_at", { ascending: false })
          .limit(MAX_RECENT_NOTIFICATIONS),
        supabase
          .from("notifications")
          .select("id", { count: "exact", head: true })
          .eq("user_id", user.id)
          .eq("is_read", false),
      ]);
    }

    if (listRes.error) {
      return { success: false, items: [], unreadCount: 0 };
    }

    const items: NotificationItem[] = (listRes.data ?? []).map((row) => ({
      id: row.id,
      userId: row.user_id,
      type: row.type,
      title: row.title,
      message: row.message,
      href: row.href,
      requestId: row.request_id,
      isRead: row.is_read,
      readAt: row.read_at,
      createdAt: row.created_at,
    }));

    return {
      success: true,
      items,
      unreadCount:
        typeof countRes.count === "number"
          ? countRes.count
          : items.filter((i) => !i.isRead).length,
    };
  } catch {
    return { success: false, items: [], unreadCount: 0 };
  }
}

/**
 * Marks a single notification belonging to the current user as read.
 */
export async function markNotificationReadAction(
  rawInput: MarkNotificationReadInput
): Promise<MarkNotificationsResult> {
  const parsed = markNotificationReadSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { success: false, message: "Invalid notification ID." };
  }

  const supabase = await createClient();
  if (!supabase) {
    return { success: false, message: "Database connection unavailable." };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, message: "Please sign in first." };
  }

  const { error } = await supabase
    .from("notifications")
    .update({
      is_read: true,
      read_at: new Date().toISOString(),
    })
    .eq("id", parsed.data.notificationId)
    .eq("user_id", user.id)
    .eq("is_read", false);

  if (error) {
    return { success: false, message: error.message };
  }

  return { success: true };
}

/**
 * Marks all active unread notifications belonging to the current user as read.
 */
export async function markAllNotificationsReadAction(): Promise<MarkNotificationsResult> {
  const supabase = await createClient();
  if (!supabase) {
    return { success: false, message: "Database connection unavailable." };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, message: "Please sign in first." };
  }

  const nowIso = new Date().toISOString();
  let { error } = await supabase
    .from("notifications")
    .update({
      is_read: true,
      read_at: nowIso,
    })
    .eq("user_id", user.id)
    .is("archived_at", null)
    .eq("is_read", false);

  if (isMissingArchiveColumnError(error)) {
    ({ error } = await supabase
      .from("notifications")
      .update({
        is_read: true,
        read_at: nowIso,
      })
      .eq("user_id", user.id)
      .eq("is_read", false));
  }

  if (error) {
    return { success: false, message: error.message };
  }

  return { success: true };
}

/**
 * Soft-archives all active notifications belonging to the current user so
 * the bell feed clears cleanly without deleting audit/notification history.
 */
export async function clearAllNotificationsAction(): Promise<MarkNotificationsResult> {
  const supabase = await createClient();
  if (!supabase) {
    return { success: false, message: "Database connection unavailable." };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, message: "Please sign in first." };
  }

  const nowIso = new Date().toISOString();
  const { error } = await supabase
    .from("notifications")
    .update({
      archived_at: nowIso,
      is_read: true,
      read_at: nowIso,
    })
    .eq("user_id", user.id)
    .is("archived_at", null);

  if (isMissingArchiveColumnError(error)) {
    return {
      success: false,
      message:
        "Clear notifications requires the latest database migration (`npm run db:push`).",
    };
  }

  if (error) {
    return { success: false, message: error.message };
  }

  return { success: true };
}
