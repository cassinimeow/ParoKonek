import { headers } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  extractSessionIdFromAccessToken,
  extractSessionIdFromClaims,
  isUuidString,
  maskIpAddress,
  parseUserAgent,
  shouldTouchSessionLastSeen,
  type ParsedDeviceInfo,
} from "@/lib/utils/device-sessions";
import type { Database, SessionRevokeReason } from "@/types/database";

export interface RequestDeviceContext extends ParsedDeviceInfo {
  ipMasked: string | null;
}

export interface RecordSessionResult {
  active: boolean;
  revoked: boolean;
}

/**
 * Reads safe browser/OS/masked-IP metadata from the incoming Next.js headers.
 */
export async function readRequestDeviceContext(): Promise<RequestDeviceContext> {
  try {
    const headerStore = await headers();
    const userAgent = headerStore.get("user-agent");
    const forwardedFor =
      headerStore.get("x-forwarded-for") ?? headerStore.get("x-real-ip");
    return {
      ...parseUserAgent(userAgent),
      ipMasked: maskIpAddress(forwardedFor),
    };
  } catch {
    return {
      ...parseUserAgent(null),
      ipMasked: null,
    };
  }
}

/**
 * Resolves the caller's verified `session_id` UUID from JWT claims (falling back
 * to the session access token if custom claim propagation omits `session_id`).
 */
export async function getCurrentVerifiedSessionId(
  supabase: SupabaseClient<Database>
): Promise<string | null> {
  try {
    const { data, error } = await supabase.auth.getClaims();
    if (!error) {
      const fromClaims = extractSessionIdFromClaims(
        data?.claims as Record<string, unknown> | undefined
      );
      if (fromClaims) return fromClaims;
    }

    const { data: sessionData } = await supabase.auth.getSession();
    return extractSessionIdFromAccessToken(sessionData?.session?.access_token);
  } catch {
    return null;
  }
}

/**
 * Inserts or throttled-updates `public.user_sessions` for an active device.
 * Never resurrects an already revoked session row.
 */
export async function recordOrTouchUserSession(params: {
  supabase: SupabaseClient<Database>;
  userId: string;
  sessionId: string | null | undefined;
  forceTouch?: boolean;
}): Promise<RecordSessionResult> {
  const { supabase, userId, sessionId, forceTouch = false } = params;
  if (!isUuidString(sessionId)) {
    return { active: false, revoked: false };
  }

  const normalizedSessionId = sessionId.trim().toLowerCase();

  try {
    const { data: existing, error: selectError } = await supabase
      .from("user_sessions")
      .select("session_id, last_seen_at, revoked_at")
      .eq("session_id", normalizedSessionId)
      .eq("user_id", userId)
      .maybeSingle();

    if (selectError) {
      return { active: false, revoked: false };
    }

    if (existing?.revoked_at) {
      return { active: false, revoked: true };
    }

    const nowIso = new Date().toISOString();

    if (existing) {
      if (forceTouch || shouldTouchSessionLastSeen(existing.last_seen_at)) {
        const device = await readRequestDeviceContext();
        await supabase
          .from("user_sessions")
          .update({
            device_label: device.deviceLabel,
            device_type: device.deviceType,
            browser_name: device.browserName,
            os_name: device.osName,
            ip_masked: device.ipMasked,
            last_seen_at: nowIso,
          })
          .eq("session_id", normalizedSessionId)
          .eq("user_id", userId)
          .is("revoked_at", null);
      }
      return { active: true, revoked: false };
    }

    const device = await readRequestDeviceContext();
    const { error: insertError } = await supabase.from("user_sessions").insert({
      session_id: normalizedSessionId,
      user_id: userId,
      device_label: device.deviceLabel,
      device_type: device.deviceType,
      browser_name: device.browserName,
      os_name: device.osName,
      ip_masked: device.ipMasked,
      created_at: nowIso,
      last_seen_at: nowIso,
    });

    if (insertError && !insertError.message.toLowerCase().includes("duplicate")) {
      return { active: false, revoked: false };
    }

    return { active: true, revoked: false };
  } catch {
    return { active: false, revoked: false };
  }
}

/**
 * Marks a single session row as revoked without deleting audit history.
 */
export async function markSessionRevoked(params: {
  supabase: SupabaseClient<Database>;
  userId: string;
  sessionId: string | null | undefined;
  reason: SessionRevokeReason;
}): Promise<boolean> {
  const { supabase, userId, sessionId, reason } = params;
  if (!isUuidString(sessionId)) return false;

  try {
    const { data, error } = await supabase
      .from("user_sessions")
      .update({
        revoked_at: new Date().toISOString(),
        revoked_reason: reason,
      })
      .eq("session_id", sessionId.trim().toLowerCase())
      .eq("user_id", userId)
      .is("revoked_at", null)
      .select("session_id");

    return !error && (data?.length ?? 0) > 0;
  } catch {
    return false;
  }
}

/**
 * Marks all active sessions for `userId` (except `keepSessionId`) as revoked.
 * Returns the number of session rows transitioned.
 */
export async function markOtherSessionsRevoked(params: {
  supabase: SupabaseClient<Database>;
  userId: string;
  keepSessionId?: string | null;
  reason: SessionRevokeReason;
}): Promise<number> {
  const { supabase, userId, keepSessionId, reason } = params;

  try {
    let query = supabase
      .from("user_sessions")
      .update({
        revoked_at: new Date().toISOString(),
        revoked_reason: reason,
      })
      .eq("user_id", userId)
      .is("revoked_at", null);

    if (isUuidString(keepSessionId)) {
      query = query.neq("session_id", keepSessionId.trim().toLowerCase());
    }

    const { data, error } = await query.select("session_id");
    if (error) return 0;
    return data?.length ?? 0;
  } catch {
    return 0;
  }
}
