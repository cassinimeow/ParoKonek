import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@/types/database";
import { extractSessionIdFromClaims } from "@/lib/utils/device-sessions";
import { getSupabaseEnv } from "@/lib/validations/env";

const PARISHIONER_PROTECTED_PREFIXES = [
  "/home",
  "/services",
  "/ticket",
  "/profile",
];

function hasSupabaseAuthCookie(request: NextRequest): boolean {
  return request.cookies
    .getAll()
    .some(
      (cookie) =>
        cookie.name.startsWith("sb-") && cookie.name.includes("-auth-token")
    );
}

export async function updateSession(
  request: NextRequest
): Promise<NextResponse> {
  const pathname = request.nextUrl.pathname;
  const isParishionerRoute = PARISHIONER_PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
  const isStaffRoute =
    pathname === "/staff" || pathname.startsWith("/staff/");
  const isProtectedRoute = isParishionerRoute || isStaffRoute;

  const status = getSupabaseEnv();
  if (!status.configured) {
    return NextResponse.next({ request });
  }

  // Fast path: unauthenticated visitors carry no Supabase auth cookie.
  // Avoid initializing a Supabase client or making auth round-trips on public routes.
  if (!hasSupabaseAuthCookie(request)) {
    if (isProtectedRoute) {
      const redirectUrl = request.nextUrl.clone();
      redirectUrl.pathname = "/";
      redirectUrl.searchParams.set("auth", "login");
      redirectUrl.searchParams.set("next", pathname);
      return NextResponse.redirect(redirectUrl);
    }
    return NextResponse.next({ request });
  }

  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabase = createServerClient<Database>(
    status.env.NEXT_PUBLIC_SUPABASE_URL,
    status.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({
            request,
          });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
          if (headers) {
            Object.entries(headers).forEach(([key, value]) => {
              supabaseResponse.headers.set(key, value);
            });
          }
        },
      },
    }
  );

  // `getClaims()` verifies the JWT locally via cached JWKS public keys (and
  // refreshes expired tokens automatically), avoiding a remote /auth/v1/user
  // HTTP round-trip on every route transition and prefetch.
  const { data } = await supabase.auth.getClaims();
  const hasValidClaims = Boolean(data?.claims?.sub);

  if (isProtectedRoute && !hasValidClaims) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = "/";
    redirectUrl.searchParams.set("auth", "login");
    redirectUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(redirectUrl);
  }

  // Enforce remote device revocation cleanly on protected portal routes.
  if (isProtectedRoute && hasValidClaims) {
    const sessionId = extractSessionIdFromClaims(
      data?.claims as Record<string, unknown> | undefined
    );
    if (sessionId) {
      const { data: revokedRow } = await supabase
        .from("user_sessions")
        .select("session_id")
        .eq("session_id", sessionId)
        .not("revoked_at", "is", null)
        .maybeSingle();

      if (revokedRow) {
        await supabase.auth.signOut({ scope: "local" });
        const redirectUrl = request.nextUrl.clone();
        redirectUrl.pathname = "/";
        redirectUrl.searchParams.set("auth", "login");
        redirectUrl.searchParams.set("session_revoked", "1");
        const revokedRedirect = NextResponse.redirect(redirectUrl);
        supabaseResponse.cookies.getAll().forEach((cookie) => {
          revokedRedirect.cookies.set(cookie.name, cookie.value, cookie);
        });
        return revokedRedirect;
      }
    }
  }

  // Note: Staff/admin role authorization and redirects are enforced directly by
  // `requireStaffPageUser()` on every `/staff/*` page alongside Postgres RLS,
  // avoiding a duplicate sequential `profiles` round trip in middleware.
  return supabaseResponse;
}
