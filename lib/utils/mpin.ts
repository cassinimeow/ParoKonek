import { createHash, createHmac } from "node:crypto";

const MIN_PEPPER_LENGTH = 16;

function getMpinPepperSecret(): string | null {
  const raw = process.env.MPIN_PEPPER_SECRET?.trim();
  if (!raw || raw.length < MIN_PEPPER_LENGTH) {
    return null;
  }
  return raw;
}

/**
 * Returns true when `MPIN_PEPPER_SECRET` (>= 16 chars) is configured in server env.
 * When enabled, newly created/updated/auto-migrated MPINs use HMAC-SHA256 v2 credentials
 * so attackers cannot call Supabase Auth `/auth/v1/token` directly even if they know
 * an email and public codebase constants.
 */
export function isMpinPepperConfigured(): boolean {
  return getMpinPepperSecret() !== null;
}

/**
 * Legacy v1 derivation kept strictly for authenticating existing un-migrated accounts
 * and for local environments where `MPIN_PEPPER_SECRET` is not yet configured.
 */
export function deriveLegacySupabasePasswordFromMpin(
  email: string,
  mpin: string
): string {
  const normalizedEmail = email.trim().toLowerCase();
  const cleanMpin = mpin.trim();
  const digest = createHash("sha256")
    .update(`parokonek-mpin-v1:${normalizedEmail}:${cleanMpin}`)
    .digest("hex")
    .slice(0, 16);
  return `PK#${cleanMpin}!${digest}`;
}

/**
 * Hardened v2 HMAC-SHA256 derivation keyed by server-only `MPIN_PEPPER_SECRET`.
 * Note: omits the raw 4-digit MPIN literal from the output password string and keeps
 * output bounded to 36 ASCII characters (`PK2#` + 32 hex chars) within Supabase limits.
 */
export function derivePepperedSupabasePasswordFromMpin(
  email: string,
  mpin: string
): string {
  const pepper = getMpinPepperSecret();
  if (!pepper) {
    throw new Error("MPIN_PEPPER_SECRET is not configured.");
  }
  const normalizedEmail = email.trim().toLowerCase();
  const cleanMpin = mpin.trim();
  const digest = createHmac("sha256", pepper)
    .update(`parokonek-mpin-v2:${normalizedEmail}:${cleanMpin}`)
    .digest("hex")
    .slice(0, 32);
  return `PK2#${digest}`;
}

/**
 * Expands a user's 4-digit MPIN + normalized email into a deterministic Supabase Auth
 * password, preferring v2 HMAC-SHA256 when `MPIN_PEPPER_SECRET` is configured.
 */
export function deriveSupabasePasswordFromMpin(
  email: string,
  mpin: string
): string {
  if (isMpinPepperConfigured()) {
    return derivePepperedSupabasePasswordFromMpin(email, mpin);
  }
  return deriveLegacySupabasePasswordFromMpin(email, mpin);
}

/**
 * Extracts and hashes the caller's first client IP from proxy headers so raw
 * IP addresses are never persisted in Postgres (`login_ip_attempts`) per RA 10173.
 */
export function hashClientIp(rawIpHeader: string | null): string | null {
  if (!rawIpHeader) return null;
  const firstIp = rawIpHeader.split(",")[0]?.trim().toLowerCase();
  if (!firstIp) return null;

  const pepper = getMpinPepperSecret();
  if (pepper) {
    return createHmac("sha256", pepper)
      .update(`parokonek-ip-v2:${firstIp}`)
      .digest("hex");
  }

  return createHash("sha256")
    .update(`parokonek-ip-v1:${firstIp}`)
    .digest("hex");
}
