const LOCALHOST_DEFAULT_URL = "http://localhost:3000";

function normalizeBaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, "");
  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return trimmed;
  }
  return `https://${trimmed}`;
}

/**
 * Resolves the canonical application origin for verification redirects and email links.
 * Falls back to Vercel's automatic deployment URLs when hosted on Vercel so links
 * never accidentally point to localhost.
 */
export function getSiteBaseUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  const isVercelRuntime = Boolean(process.env.VERCEL);

  if (explicit && (!isVercelRuntime || !explicit.includes("localhost"))) {
    return normalizeBaseUrl(explicit);
  }

  if (
    process.env.VERCEL_ENV === "production" &&
    process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim()
  ) {
    return normalizeBaseUrl(process.env.VERCEL_PROJECT_PRODUCTION_URL);
  }

  if (process.env.VERCEL_URL?.trim()) {
    return normalizeBaseUrl(process.env.VERCEL_URL);
  }

  return explicit ? normalizeBaseUrl(explicit) : LOCALHOST_DEFAULT_URL;
}
