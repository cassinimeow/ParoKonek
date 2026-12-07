import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { notifyRequestCompleted } from "@/lib/email/resend";
import {
  format24hTimeTo12h,
  formatServiceTypeLabel,
  isTicketPastValidUntil,
} from "@/lib/utils/requests-display";
import { getManilaTodayIso } from "@/lib/utils/scheduling";
import { isStaffOrAdminRole } from "@/lib/utils/roles";
import {
  ticketValidateRequestSchema,
  type TicketEligibility,
  type TicketValidateApiResponse,
  type ValidatedTicketPayload,
} from "@/lib/validations/tickets";
import type { Database } from "@/types/database";

type TicketRow = Database["public"]["Tables"]["tickets"]["Row"];
type RequestRow = Database["public"]["Tables"]["service_requests"]["Row"];

function revalidateTicketRelatedPaths(requestId: string): void {
  revalidatePath("/queue-display");
  revalidatePath("/staff");
  revalidatePath("/staff/requests");
  revalidatePath(`/staff/requests/${requestId}`);
  revalidatePath("/staff/scanner");
  revalidatePath("/staff/audit-logs");
  revalidatePath("/home");
  revalidatePath("/ticket");
}

function buildStatusMessage(
  eligibility: TicketEligibility,
  ticket: TicketRow,
  request: RequestRow
): string {
  switch (eligibility) {
    case "valid":
      return `Ticket ${ticket.ticket_code} is active and ready for physical ID verification.`;
    case "claimed":
      return `Claim completed! Ticket ${ticket.ticket_code} (${request.reference_no}) marked as Used and Completed.`;
    case "already_used":
      return `Ticket ${ticket.ticket_code} has already been used and cannot be redeemed twice.`;
    case "expired":
      return `Ticket ${ticket.ticket_code} has expired and is no longer valid for claiming.`;
    case "not_approved":
      return `Linked request ${request.reference_no} is currently "${request.status.replace(/_/g, " ")}" and cannot be claimed.`;
  }
}

export async function POST(
  request: Request
): Promise<NextResponse<TicketValidateApiResponse>> {
  const supabase = await createClient();
  if (!supabase) {
    return NextResponse.json(
      { success: false, message: "Database connection is not configured." },
      { status: 500 }
    );
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json(
      { success: false, message: "Authentication required." },
      { status: 401 }
    );
  }

  const { data: actorProfile } = await supabase
    .from("profiles")
    .select("role, full_name")
    .eq("id", user.id)
    .maybeSingle();

  if (!actorProfile || !isStaffOrAdminRole(actorProfile.role)) {
    return NextResponse.json(
      {
        success: false,
        message: "Forbidden: Parish staff or administrator access required.",
      },
      { status: 403 }
    );
  }

  const rawBody = await request.json().catch(() => null);
  const parsed = ticketValidateRequestSchema.safeParse(rawBody);

  if (!parsed.success) {
    return NextResponse.json(
      {
        success: false,
        message:
          parsed.error.issues[0]?.message ?? "Invalid QR ticket request.",
      },
      { status: 400 }
    );
  }

  const normalizedCode = parsed.data.code.trim().toUpperCase();

  let { data: ticketRow } = await supabase
    .from("tickets")
    .select("*")
    .eq("ticket_code", normalizedCode)
    .maybeSingle();

  // Manual fallback: allow lookup by request reference_no (e.g. PK-2026-00001)
  if (!ticketRow && normalizedCode.startsWith("PK-")) {
    const { data: reqByRef } = await supabase
      .from("service_requests")
      .select("id")
      .eq("reference_no", normalizedCode)
      .is("archived_at", null)
      .maybeSingle();

    if (reqByRef) {
      const { data: ticketByReq } = await supabase
        .from("tickets")
        .select("*")
        .eq("request_id", reqByRef.id)
        .maybeSingle();

      ticketRow = ticketByReq;
    }
  }

  if (!ticketRow) {
    return NextResponse.json(
      {
        success: false,
        message: `No QR ticket found for "${normalizedCode}". Please verify the code and try again.`,
      },
      { status: 404 }
    );
  }

  let ticket = ticketRow as TicketRow;

  const { data: reqData } = await supabase
    .from("service_requests")
    .select("*")
    .eq("id", ticket.request_id)
    .maybeSingle();

  if (!reqData || reqData.archived_at) {
    return NextResponse.json(
      {
        success: false,
        message: "Linked service request was not found or has been archived.",
      },
      { status: 404 }
    );
  }

  let reqRow = reqData as RequestRow;

  // Enforce expiry immediately if active ticket is past valid_until
  if (ticket.status === "active" && isTicketPastValidUntil(ticket.valid_until)) {
    const { data: expiredTicket } = await supabase
      .from("tickets")
      .update({ status: "expired" })
      .eq("id", ticket.id)
      .eq("status", "active")
      .select("*")
      .maybeSingle();

    if (expiredTicket) {
      ticket = expiredTicket as TicketRow;
    }

    if (reqRow.status === "approved") {
      const { data: expiredReq } = await supabase
        .from("service_requests")
        .update({ status: "expired" })
        .eq("id", reqRow.id)
        .eq("status", "approved")
        .select("*")
        .maybeSingle();

      if (expiredReq) {
        reqRow = expiredReq as RequestRow;
      }
    }

    revalidateTicketRelatedPaths(reqRow.id);
  }

  const profileIds = [reqRow.user_id, ticket.scanned_by].filter(
    (id): id is string => Boolean(id)
  );

  const [profilesRes, scheduleRes, docsRes] = await Promise.all([
    supabase
      .from("profiles")
      .select("id, full_name, email, contact_number")
      .in("id", profileIds),
    reqRow.mass_schedule_id
      ? supabase
          .from("mass_schedules")
          .select("mass_time, label, language")
          .eq("id", reqRow.mass_schedule_id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    supabase
      .from("request_documents")
      .select("id, review_status")
      .eq("request_id", reqRow.id),
  ]);

  const profileById = new Map(
    (profilesRes.data ?? []).map((p) => [p.id, p])
  );
  const parishioner = reqRow.user_id
    ? profileById.get(reqRow.user_id)
    : undefined;
  const scannerProfile = ticket.scanned_by
    ? profileById.get(ticket.scanned_by)
    : undefined;

  const docs = docsRes.data ?? [];
  const acceptedDocumentsCount = docs.filter(
    (d) => d.review_status === "accepted"
  ).length;

  const massScheduleLabel = scheduleRes.data
    ? `${format24hTimeTo12h(scheduleRes.data.mass_time)} · ${scheduleRes.data.label} (${scheduleRes.data.language})`
    : null;

  const todayIso = getManilaTodayIso();
  const isBeforeClaimDate = Boolean(
    reqRow.claim_date && todayIso < reqRow.claim_date
  );

  let eligibility: TicketEligibility = "valid";
  if (ticket.status === "used") {
    eligibility = "already_used";
  } else if (ticket.status === "expired" || reqRow.status === "expired") {
    eligibility = "expired";
  } else if (reqRow.status !== "approved") {
    eligibility = "not_approved";
  }

  const buildPayload = (
    overrideEligibility: TicketEligibility,
    currentTicket: TicketRow,
    currentReq: RequestRow,
    scannerNameOverride?: string | null
  ): ValidatedTicketPayload => ({
    ticket: {
      id: currentTicket.id,
      ticketCode: currentTicket.ticket_code,
      status: currentTicket.status,
      validUntil: currentTicket.valid_until,
      amountReceived: currentTicket.amount_received,
      scannedAt: currentTicket.scanned_at,
      scannedByName:
        scannerNameOverride ?? scannerProfile?.full_name ?? null,
    },
    request: {
      id: currentReq.id,
      referenceNo: currentReq.reference_no,
      serviceType: currentReq.service_type,
      status: currentReq.status,
      claimDate: currentReq.claim_date,
      massDate: currentReq.mass_date,
      massScheduleLabel,
      staffRemarks: currentReq.staff_remarks,
      formPayload: currentReq.form_payload,
      createdAt: currentReq.created_at,
    },
    parishioner: {
      fullName: parishioner?.full_name ?? "Parishioner",
      email: parishioner?.email ?? "",
      contactNumber: parishioner?.contact_number ?? null,
    },
    documentsCount: docs.length,
    acceptedDocumentsCount,
    eligibility: overrideEligibility,
    isBeforeClaimDate,
    todayIso,
    message: buildStatusMessage(overrideEligibility, currentTicket, currentReq),
  });

  if (parsed.data.action === "lookup") {
    const payload = buildPayload(eligibility, ticket, reqRow);
    return NextResponse.json({
      success: eligibility === "valid",
      message: payload.message,
      payload,
    });
  }

  // Action === "claim"
  if (eligibility !== "valid") {
    const payload = buildPayload(eligibility, ticket, reqRow);
    return NextResponse.json(
      {
        success: false,
        message: payload.message,
        payload,
      },
      { status: 409 }
    );
  }

  const nowIso = new Date().toISOString();
  const amount =
    typeof parsed.data.amountReceived === "number"
      ? Number(parsed.data.amountReceived.toFixed(2))
      : null;

  const { data: claimedTicket, error: claimErr } = await supabase
    .from("tickets")
    .update({
      status: "used",
      scanned_by: user.id,
      scanned_at: nowIso,
      amount_received: amount,
    })
    .eq("id", ticket.id)
    .eq("status", "active")
    .select("*")
    .maybeSingle();

  if (claimErr || !claimedTicket) {
    return NextResponse.json(
      {
        success: false,
        message:
          claimErr?.message ??
          "Ticket could not be claimed because it was already used or updated.",
      },
      { status: 409 }
    );
  }

  const { data: completedReq, error: reqUpdateErr } = await supabase
    .from("service_requests")
    .update({
      status: "completed",
      ...(reqRow.queue_status ? { queue_status: "completed" as const } : {}),
    })
    .eq("id", reqRow.id)
    .eq("status", "approved")
    .select("*")
    .maybeSingle();

  if (reqUpdateErr || !completedReq) {
    // Attempt rollback so ticket and request states never diverge
    await supabase
      .from("tickets")
      .update({
        status: "active",
        scanned_by: null,
        scanned_at: null,
        amount_received: null,
      })
      .eq("id", ticket.id)
      .eq("status", "used");

    return NextResponse.json(
      {
        success: false,
        message:
          reqUpdateErr?.message ??
          "Could not mark linked service request as Completed.",
      },
      { status: 500 }
    );
  }

  if (parishioner?.email) {
    await notifyRequestCompleted({
      to: parishioner.email,
      fullName: parishioner.full_name,
      referenceNo: completedReq.reference_no,
      serviceLabel: formatServiceTypeLabel(completedReq.service_type),
      ticketCode: claimedTicket.ticket_code,
      amountReceived: claimedTicket.amount_received,
    });
  }

  revalidateTicketRelatedPaths(completedReq.id);

  const payload = buildPayload(
    "claimed",
    claimedTicket as TicketRow,
    completedReq as RequestRow,
    actorProfile.full_name
  );

  return NextResponse.json({
    success: true,
    message: payload.message,
    payload,
  });
}
