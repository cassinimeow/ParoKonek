import type { DeviceType } from "@/types/database";

export interface ParsedDeviceInfo {
  deviceLabel: string;
  deviceType: DeviceType;
  browserName: string;
  osName: string;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const SESSION_TOUCH_THROTTLE_MS = 5 * 60 * 1000;

/**
 * Validates UUID format (matches Supabase `session_id` JWT claims).
 */
export function isUuidString(value: unknown): value is string {
  return typeof value === "string" && UUID_REGEX.test(value.trim());
}

/**
 * Parses a browser User-Agent string into a human-friendly device label, category,
 * browser name, and operating system without storing the raw User-Agent header.
 */
export function parseUserAgent(
  rawUa: string | null | undefined
): ParsedDeviceInfo {
  const ua = (rawUa ?? "").trim();
  if (!ua) {
    return {
      deviceLabel: "Web Browser on Unknown Device",
      deviceType: "unknown",
      browserName: "Browser",
      osName: "Unknown OS",
    };
  }

  let browserName = "Browser";
  if (/Edg\//i.test(ua) || /EdgA\//i.test(ua) || /EdgiOS\//i.test(ua)) {
    browserName = "Microsoft Edge";
  } else if (/OPR\//i.test(ua) || /Opera/i.test(ua)) {
    browserName = "Opera";
  } else if (/SamsungBrowser\//i.test(ua)) {
    browserName = "Samsung Internet";
  } else if (/Firefox\//i.test(ua) || /FxiOS\//i.test(ua)) {
    browserName = "Firefox";
  } else if (/Chrome\//i.test(ua) || /CriOS\//i.test(ua)) {
    browserName = "Chrome";
  } else if (/Safari\//i.test(ua)) {
    browserName = "Safari";
  }

  let deviceType: DeviceType = "unknown";
  let osName = "Unknown OS";

  if (/iPad/i.test(ua)) {
    deviceType = "tablet";
    osName = "iPadOS";
  } else if (/iPhone/i.test(ua)) {
    deviceType = "mobile";
    osName = "iOS";
  } else if (/Android/i.test(ua)) {
    if (/Mobile/i.test(ua)) {
      deviceType = "mobile";
      osName = "Android";
    } else {
      deviceType = "tablet";
      osName = "Android Tablet";
    }
  } else if (/Windows NT/i.test(ua) || /Windows/i.test(ua)) {
    deviceType = "desktop";
    osName = "Windows";
  } else if (/CrOS/i.test(ua)) {
    deviceType = "desktop";
    osName = "ChromeOS";
  } else if (/Macintosh|Mac OS X/i.test(ua)) {
    deviceType = "desktop";
    osName = "macOS";
  } else if (/Linux|X11/i.test(ua)) {
    deviceType = "desktop";
    osName = "Linux";
  }

  return {
    deviceLabel: `${browserName} on ${osName}`.slice(0, 120),
    deviceType,
    browserName,
    osName,
  };
}

/**
 * Masks the trailing segment of an IPv4/IPv6 address for privacy-safe session
 * identification (RA 10173 data minimization).
 */
export function maskIpAddress(
  rawIp: string | null | undefined
): string | null {
  if (!rawIp) return null;
  const firstEntry = rawIp.split(",")[0]?.trim() ?? "";
  if (!firstEntry) return null;

  let host = firstEntry;
  if (host.startsWith("[")) {
    const closeIdx = host.indexOf("]");
    if (closeIdx > 0) {
      host = host.slice(1, closeIdx);
    }
  } else if (host.includes(".") && host.includes(":")) {
    // Strip IPv4 port suffix (e.g. 203.177.12.4:54321)
    host = host.split(":")[0] ?? host;
  }

  host = host.trim();
  if (!host) return null;

  if (
    host === "127.0.0.1" ||
    host === "::1" ||
    host.toLowerCase() === "::ffff:127.0.0.1"
  ) {
    return "Local device";
  }

  const ipv4Match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const octets = ipv4Match.slice(1).map((n) => Number(n));
    if (octets.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
      return null;
    }
    return `${octets[0]}.${octets[1]}.${octets[2]}.xxx`;
  }

  if (host.includes(":")) {
    const hextets = host.split(":").filter((part) => part.length > 0);
    if (hextets.length >= 2) {
      return `${hextets[0]}:${hextets[1]}::xxxx`;
    }
  }

  return null;
}

/**
 * Reads `session_id` UUID from verified Supabase JWT claims.
 */
export function extractSessionIdFromClaims(
  claims: Record<string, unknown> | null | undefined
): string | null {
  if (!claims) return null;
  const raw = claims.session_id;
  return isUuidString(raw) ? raw.trim().toLowerCase() : null;
}

/**
 * Extracts `session_id` UUID from a raw Supabase JWT access token payload.
 * Used when recording sessions immediately after `signInWithPassword` / `verifyOtp`.
 */
export function extractSessionIdFromAccessToken(
  accessToken: string | null | undefined
): string | null {
  if (!accessToken || typeof accessToken !== "string") return null;
  const parts = accessToken.split(".");
  if (parts.length !== 3 || !parts[1]) return null;

  try {
    const json = Buffer.from(parts[1], "base64url").toString("utf8");
    const parsed = JSON.parse(json) as Record<string, unknown>;
    return extractSessionIdFromClaims(parsed);
  } catch {
    return null;
  }
}

/**
 * Returns true if the session's `last_seen_at` timestamp should be updated,
 * throttling writes on routine SSR navigations to at most once every 5 minutes.
 */
export function shouldTouchSessionLastSeen(
  lastSeenIso: string | null | undefined,
  nowMs: number = Date.now()
): boolean {
  if (!lastSeenIso) return true;
  const parsedMs = Date.parse(lastSeenIso);
  if (Number.isNaN(parsedMs)) return true;
  return nowMs - parsedMs >= SESSION_TOUCH_THROTTLE_MS;
}
