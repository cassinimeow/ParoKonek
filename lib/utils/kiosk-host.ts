/**
 * Normalizes a Host / X-Forwarded-Host header value by stripping ports,
 * whitespace, and extra comma-separated proxy entries.
 */
export function normalizeHostHeader(rawHost: string | null | undefined): string {
  if (!rawHost) return "";
  const firstEntry = rawHost.split(",")[0]?.trim().toLowerCase() ?? "";
  if (!firstEntry) return "";
  if (firstEntry.startsWith("[")) {
    const endBracket = firstEntry.indexOf("]");
    return endBracket >= 0 ? firstEntry.slice(0, endBracket + 1) : firstEntry;
  }
  return firstEntry.split(":")[0]?.trim() ?? "";
}

/**
 * Parses comma-separated `KIOSK_ALLOWED_HOSTS` entries (e.g. `kiosk.parokonek.me`).
 */
export function parseAllowedKioskHosts(
  rawEnv: string | undefined = process.env.KIOSK_ALLOWED_HOSTS
): string[] {
  if (!rawEnv) return [];
  return rawEnv
    .split(",")
    .map((entry) => normalizeHostHeader(entry))
    .filter(Boolean);
}

/**
 * Enforces optional domain isolation (`KIOSK_ALLOWED_HOSTS`).
 * When unset, all hosts are permitted (relying on signed device cookies + staff role).
 * Outside production, local loopback hosts remain permitted so localhost testing stays seamless.
 */
export function isHostAllowedForKiosk(
  rawHost: string | null | undefined,
  rawEnv: string | undefined = process.env.KIOSK_ALLOWED_HOSTS,
  nodeEnv: string | undefined = process.env.NODE_ENV
): boolean {
  const allowed = parseAllowedKioskHosts(rawEnv);
  if (allowed.length === 0) {
    return true;
  }

  const normalized = normalizeHostHeader(rawHost);
  if (!normalized) {
    return false;
  }

  if (
    nodeEnv !== "production" &&
    (normalized === "localhost" || normalized === "127.0.0.1")
  ) {
    return true;
  }

  return allowed.includes(normalized);
}
