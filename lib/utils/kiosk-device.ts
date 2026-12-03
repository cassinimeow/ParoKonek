import crypto from "node:crypto";
import { cookies, headers } from "next/headers";
import { isHostAllowedForKiosk } from "@/lib/utils/kiosk-host";
import { getManilaTodayIso } from "@/lib/utils/scheduling";

export const KIOSK_DEVICE_COOKIE = "parokonek_kiosk_device";

export type KioskDeviceMode = "kiosk" | "tv";

export interface KioskDevicePayload {
  mode: KioskDeviceMode;
  activatedBy: string;
  activatedByName: string;
  issuedDate: string;
  exp: number;
}

function getKioskSigningSecret(): string | null {
  const explicit = process.env.KIOSK_TOKEN_SECRET?.trim();
  if (explicit) {
    return explicit;
  }
  const fallback =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.CRON_SECRET?.trim() ||
    "";
  if (!fallback) {
    return null;
  }
  return crypto
    .createHash("sha256")
    .update(`parokonek-kiosk-v1:${fallback}`)
    .digest("hex");
}

/**
 * Computes end-of-day (23:59:59 Asia/Manila) Unix seconds for `todayIso`.
 */
export function computeEndOfManilaDayUnixSeconds(todayIso: string): number {
  const targetMs = Date.parse(`${todayIso}T23:59:59+08:00`);
  const fallbackSeconds = Math.floor(Date.now() / 1000) + 12 * 3600;
  if (Number.isNaN(targetMs)) {
    return fallbackSeconds;
  }
  return Math.max(
    Math.floor(Date.now() / 1000) + 60,
    Math.floor(targetMs / 1000)
  );
}

/**
 * Signs a kiosk/TV device payload with HMAC-SHA256 for HttpOnly cookie storage.
 */
export function signKioskDeviceToken(
  payload: KioskDevicePayload
): string | null {
  const secret = getKioskSigningSecret();
  if (!secret) {
    return null;
  }

  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const sig = crypto
    .createHmac("sha256", secret)
    .update(encoded)
    .digest("base64url");

  return `${encoded}.${sig}`;
}

/**
 * Verifies an HMAC-SHA256 kiosk/TV device token, expiration, Manila date, and mode.
 * Note: `"kiosk"` mode permits both kiosk intake and TV monitor viewing,
 * whereas `"tv"` mode strictly permits read-only `/queue-display` viewing.
 */
export function verifyKioskDeviceToken(
  rawToken: string | undefined | null,
  requiredMode: KioskDeviceMode = "kiosk",
  todayIsoOverride?: string
): KioskDevicePayload | null {
  if (!rawToken) return null;
  const parts = rawToken.split(".");
  if (parts.length !== 2) return null;

  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) return null;

  const secret = getKioskSigningSecret();
  if (!secret) return null;

  const expectedSig = crypto
    .createHmac("sha256", secret)
    .update(encoded)
    .digest("base64url");

  const a = Buffer.from(providedSig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
  } catch {
    return null;
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return null;
  }

  const record = parsed as Partial<KioskDevicePayload>;
  if (record.mode !== "kiosk" && record.mode !== "tv") {
    return null;
  }
  if (
    typeof record.activatedBy !== "string" ||
    typeof record.activatedByName !== "string" ||
    typeof record.issuedDate !== "string" ||
    typeof record.exp !== "number"
  ) {
    return null;
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  if (record.exp <= nowSeconds) {
    return null;
  }

  const todayIso = todayIsoOverride ?? getManilaTodayIso();
  if (record.issuedDate !== todayIso) {
    return null;
  }

  if (requiredMode === "kiosk" && record.mode !== "kiosk") {
    return null;
  }

  return {
    mode: record.mode,
    activatedBy: record.activatedBy,
    activatedByName: record.activatedByName,
    issuedDate: record.issuedDate,
    exp: record.exp,
  };
}

export async function getActiveKioskDeviceFromCookies(
  requiredMode: KioskDeviceMode = "kiosk"
): Promise<KioskDevicePayload | null> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(KIOSK_DEVICE_COOKIE)?.value;
  return verifyKioskDeviceToken(raw, requiredMode);
}

export async function isRequestHostAllowedForKiosk(): Promise<boolean> {
  const headerStore = await headers();
  const rawHost =
    headerStore.get("x-forwarded-host") ?? headerStore.get("host");
  return isHostAllowedForKiosk(rawHost);
}

/**
 * Checks whether the active request arrived over HTTPS (so localhost and LAN
 * HTTP kiosk tests still accept HttpOnly cookies during `next start`, while
 * HTTPS Vercel deployments enforce `Secure`).
 */
export async function isCurrentRequestHttps(): Promise<boolean> {
  const headerStore = await headers();
  const forwardedProto =
    headerStore
      .get("x-forwarded-proto")
      ?.split(",")[0]
      ?.trim()
      .toLowerCase() ?? "";
  if (forwardedProto) {
    return forwardedProto === "https";
  }

  const origin = headerStore.get("origin")?.trim().toLowerCase() ?? "";
  if (origin.startsWith("https://")) {
    return true;
  }

  const referer = headerStore.get("referer")?.trim().toLowerCase() ?? "";
  return referer.startsWith("https://");
}
