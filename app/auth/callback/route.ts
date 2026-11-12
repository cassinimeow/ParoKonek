import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest): Promise<NextResponse> {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const nextParam = requestUrl.searchParams.get("next") ?? "/home";
  const safeNext = nextParam.startsWith("/") ? nextParam : "/home";

  if (code) {
    const supabase = await createClient();
    if (supabase) {
      const { data, error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error && data.user) {
        const { data: profile } = await supabase
          .from("profiles")
          .select("role")
          .eq("id", data.user.id)
          .single();

        const targetPath =
          profile?.role === "staff" || profile?.role === "admin"
            ? "/staff"
            : safeNext;

        return NextResponse.redirect(
          new URL(`${targetPath}?verified=1`, requestUrl.origin)
        );
      }
    }
  }

  return NextResponse.redirect(
    new URL("/?auth=login&error=verification_failed", requestUrl.origin)
  );
}

