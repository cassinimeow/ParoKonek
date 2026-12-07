import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  filterRequestsByMonth,
  generateRequestsCsv,
  getManilaCurrentMonthKey,
  normalizeReportServiceFilter,
  type ReportProfileRecord,
  type ReportRequestRecord,
  type ReportTicketRecord,
} from "@/lib/utils/reports";
import { REPORT_MONTH_REGEX } from "@/lib/validations/admin";
import { isAdminRole } from "@/lib/utils/roles";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  const supabase = await createClient();
  if (!supabase) {
    return NextResponse.json(
      { error: "Database connection is not configured." },
      { status: 500 }
    );
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { error: "Authentication required." },
      { status: 401 }
    );
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (!profile || !isAdminRole(profile.role)) {
    return NextResponse.json(
      { error: "Forbidden: Administrator access required." },
      { status: 403 }
    );
  }

  const url = new URL(request.url);
  const rawMonth = (url.searchParams.get("month") ?? "").trim();
  const monthKey = REPORT_MONTH_REGEX.test(rawMonth)
    ? rawMonth
    : getManilaCurrentMonthKey();

  const rawService = (url.searchParams.get("service") ?? "all").trim();
  const serviceFilter = normalizeReportServiceFilter(rawService);

  let query = supabase
    .from("service_requests")
    .select(
      "id, reference_no, user_id, submission_channel, walk_in_full_name, walk_in_email, counter_amount_received, counter_completed_at, service_type, status, mass_date, claim_date, reviewed_at, form_payload, created_at"
    )
    .is("archived_at", null)
    .order("created_at", { ascending: false });

  if (serviceFilter === "certificates") {
    query = query.neq("service_type", "mass_intention");
  } else if (serviceFilter !== "all") {
    query = query.eq("service_type", serviceFilter);
  }

  const [requestsRes, ticketsRes] = await Promise.all([
    query,
    supabase
      .from("tickets")
      .select(
        "request_id, ticket_code, status, valid_until, amount_received, scanned_at"
      ),
  ]);

  if (requestsRes.error) {
    return NextResponse.json(
      { error: requestsRes.error.message },
      { status: 500 }
    );
  }

  const allRequests: ReportRequestRecord[] = requestsRes.data ?? [];
  const filteredRequests = filterRequestsByMonth(allRequests, monthKey);

  const requesterIds = Array.from(
    new Set(
      filteredRequests
        .map((r) => r.user_id)
        .filter((id): id is string => Boolean(id))
    )
  );

  const profileMap = new Map<string, ReportProfileRecord>();
  if (requesterIds.length > 0) {
    const { data: profiles } = await supabase
      .from("profiles")
      .select("id, full_name, email, contact_number")
      .in("id", requesterIds);

    for (const p of profiles ?? []) {
      profileMap.set(p.id, p);
    }
  }

  const ticketByRequestId = new Map<string, ReportTicketRecord>(
    (ticketsRes.data ?? []).map((t) => [t.request_id, t])
  );

  const csvBody = generateRequestsCsv(
    filteredRequests,
    profileMap,
    ticketByRequestId
  );

  const safeSuffix =
    serviceFilter === "all"
      ? monthKey
      : `${monthKey}-${serviceFilter.replace(/_/g, "-")}`;

  return new Response(csvBody, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="parokonek-requests-${safeSuffix}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
