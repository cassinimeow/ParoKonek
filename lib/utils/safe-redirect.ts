const DUMMY_ORIGIN = "http://parokonek.local";

/**
 * Validates that a post-auth redirect target stays on our own origin.
 * Rejects protocol-relative (`//evil.com`), backslash (`/\evil.com`), and
 * absolute external URLs so authentication callbacks cannot open-redirect.
 */
export function resolveSafeInternalPath(
  rawPath: string | null | undefined,
  fallback = "/home"
): string {
  if (!rawPath) return fallback;
  const trimmed = rawPath.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.startsWith("/\\")
  ) {
    return fallback;
  }

  try {
    const parsed = new URL(trimmed, DUMMY_ORIGIN);
    if (parsed.origin !== DUMMY_ORIGIN) {
      return fallback;
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}
