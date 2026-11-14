import { NextResponse } from "next/server";
import { getSupabaseEnv } from "@/lib/validations/env";

export const dynamic = "force-dynamic";

/**
 * Lightweight readiness endpoint for production uptime and deployment smoke checks.
 * Never exposes secret values or user records.
 */
export async function GET(): Promise<NextResponse> {
  const supabaseEnv = getSupabaseEnv();

  return NextResponse.json(
    {
      ok: supabaseEnv.configured,
      status: supabaseEnv.configured ? "healthy" : "degraded",
      supabaseConfigured: supabaseEnv.configured,
      timestamp: new Date().toISOString(),
    },
    { status: supabaseEnv.configured ? 200 : 503 }
  );
}
