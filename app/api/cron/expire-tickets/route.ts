import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<NextResponse> {
  const cronSecret = process.env.CRON_SECRET?.trim();
  const adminClient = createAdminClient();

  if (!cronSecret || !adminClient) {
    return NextResponse.json(
      {
        success: false,
        message:
          "Expiration cron requires CRON_SECRET and SUPABASE_SERVICE_ROLE_KEY environment variables.",
      },
      { status: 503 }
    );
  }

  const authHeader = request.headers.get("authorization");
  if (authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json(
      { success: false, message: "Unauthorized cron invocation." },
      { status: 401 }
    );
  }

  const nowIso = new Date().toISOString();

  const { data: overdueTickets, error: fetchError } = await adminClient
    .from("tickets")
    .select("id, request_id")
    .eq("status", "active")
    .lt("valid_until", nowIso);

  if (fetchError) {
    return NextResponse.json(
      { success: false, message: fetchError.message },
      { status: 500 }
    );
  }

  if (!overdueTickets || overdueTickets.length === 0) {
    return NextResponse.json({
      success: true,
      expiredTickets: 0,
      expiredRequests: 0,
      checkedAt: nowIso,
    });
  }

  const ticketIds = overdueTickets.map((t) => t.id);
  const requestIds = overdueTickets.map((t) => t.request_id);

  const { data: updatedTickets, error: ticketErr } = await adminClient
    .from("tickets")
    .update({ status: "expired" })
    .in("id", ticketIds)
    .eq("status", "active")
    .select("id");

  if (ticketErr) {
    return NextResponse.json(
      { success: false, message: ticketErr.message },
      { status: 500 }
    );
  }

  const { data: updatedRequests, error: reqErr } = await adminClient
    .from("service_requests")
    .update({ status: "expired" })
    .in("id", requestIds)
    .eq("status", "approved")
    .select("id");

  if (reqErr) {
    return NextResponse.json(
      {
        success: false,
        expiredTickets: updatedTickets?.length ?? 0,
        message: reqErr.message,
      },
      { status: 500 }
    );
  }

  return NextResponse.json({
    success: true,
    expiredTickets: updatedTickets?.length ?? 0,
    expiredRequests: updatedRequests?.length ?? 0,
    checkedAt: nowIso,
  });
}
