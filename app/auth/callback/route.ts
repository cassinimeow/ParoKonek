import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { recordOrTouchUserSession } from "@/lib/supabase/user-sessions";
import { extractSessionIdFromAccessToken } from "@/lib/utils/device-sessions";
import { isStaffOrAdminRole } from "@/lib/utils/roles";
import { resolveSafeInternalPath } from "@/lib/utils/safe-redirect";

export async function GET(request: NextRequest): Promise<NextResponse> {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const safeNext = resolveSafeInternalPath(
    requestUrl.searchParams.get("next"),
    "/home"
  );

  if (code) {
    const supabase = await createClient();
    if (supabase) {
      const { data, error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error && data.user) {
        await recordOrTouchUserSession({
          supabase,
          userId: data.user.id,
          sessionId: extractSessionIdFromAccessToken(
            data.session?.access_token
          ),
          forceTouch: true,
        });

        const { data: profile } = await supabase
          .from("profiles")
          .select("role")
          .eq("id", data.user.id)
          .single();

        const targetPath = isStaffOrAdminRole(profile?.role)
          ? "/staff"
          : safeNext;

        const redirectUrl = new URL(targetPath, requestUrl.origin);
        redirectUrl.searchParams.set("verified", "1");

        return NextResponse.redirect(redirectUrl);
      }
    }
  }

  return NextResponse.redirect(
    new URL("/?auth=login&error=verification_failed", requestUrl.origin)
  );
}

