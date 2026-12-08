"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import {
  documentReviewSchema,
  staffDecisionSchema,
  type DocumentReviewInput,
  type StaffDecisionInput,
} from "@/lib/validations/staff";
import {
  computeEarliestClaimDateIso,
  computeTicketExpiryTimestamptz,
  formatReadableDate,
  getManilaTodayIso,
  validateClaimDateForRequest,
  type ClosedDateRule,
  type OfficeHourRule,
} from "@/lib/utils/scheduling";
import {
  formatManilaTimestamp,
  formatServiceTypeLabel,
  getDocumentApprovalBlockReason,
  isCertificateServiceType,
} from "@/lib/utils/requests-display";
import { generateRandomTicketCode } from "@/lib/utils/tickets";
import { isStaffOrAdminRole } from "@/lib/utils/roles";
import {
  notifyRequestApproved,
  notifyRequestDeclined,
  notifyRequestReturned,
} from "@/lib/email/resend";
import type { ServiceType, UserRole } from "@/types/database";

export interface StaffActionResult {
  success: boolean;
  message: string;
}

async function requireStaffActor(): Promise<
  | {
      ok: true;
      supabase: NonNullable<Awaited<ReturnType<typeof createClient>>>;
      userId: string;
      role: UserRole;
    }
  | { ok: false; message: string }
> {
  const supabase = await createClient();
  if (!supabase) {
    return { ok: false, message: "Database connection is not configured." };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, message: "Please sign in first." };
  }

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (error || !profile || !isStaffOrAdminRole(profile.role)) {
    return {
      ok: false,
      message: "Unauthorized: Parish staff or administrator access required.",
    };
  }

  return { ok: true, supabase, userId: user.id, role: profile.role };
}

function revalidateStaffAndParishionerPaths(requestId: string): void {
  revalidatePath("/staff");
  revalidatePath("/staff/requests");
  revalidatePath(`/staff/requests/${requestId}`);
  revalidatePath("/staff/scanner");
  revalidatePath("/staff/audit-logs");
  revalidatePath("/queue-display");
  revalidatePath("/home");
  revalidatePath("/services");
  revalidatePath("/ticket");
}

async function issueUniqueTicketRow(params: {
  supabase: NonNullable<Awaited<ReturnType<typeof createClient>>>;
  requestId: string;
  validUntilIso: string;
}): Promise<{ ok: true; ticketCode: string } | { ok: false; message: string }> {
  const { supabase, requestId, validUntilIso } = params;

  const { data: existingTicket } = await supabase
    .from("tickets")
    .select("ticket_code")
    .eq("request_id", requestId)
    .maybeSingle();

  if (existingTicket) {
    return { ok: true, ticketCode: existingTicket.ticket_code };
  }

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const ticketCode = generateRandomTicketCode();
    const { data: inserted, error } = await supabase
      .from("tickets")
      .insert({
        request_id: requestId,
        ticket_code: ticketCode,
        status: "active",
        valid_until: validUntilIso,
      })
      .select("ticket_code")
      .single();

    if (!error && inserted) {
      return { ok: true, ticketCode: inserted.ticket_code };
    }

    // Retry only if a rare ticket_code collision occurred
    if (!error?.message?.includes("ticket_code")) {
      return {
        ok: false,
        message: error?.message ?? "Failed to issue QR ticket.",
      };
    }
  }

  return {
    ok: false,
    message: "Unable to generate a unique ticket code. Please try again.",
  };
}

export async function startReviewRequestAction(
  requestId: string
): Promise<StaffActionResult> {
  const auth = await requireStaffActor();
  if (!auth.ok) {
    return { success: false, message: auth.message };
  }

  const parsedId = z.string().uuid("Invalid request ID.").safeParse(requestId);
  if (!parsedId.success) {
    return { success: false, message: "Invalid request reference." };
  }

  const { data: existing, error: fetchError } = await auth.supabase
    .from("service_requests")
    .select("id, status, archived_at")
    .eq("id", parsedId.data)
    .single();

  if (fetchError || !existing || existing.archived_at) {
    return { success: false, message: "Service request not found." };
  }

  if (existing.status === "under_review") {
    return {
      success: true,
      message: "This request is already Under Review.",
    };
  }

  if (existing.status !== "pending") {
    return {
      success: false,
      message: "Only Pending requests can be marked Under Review.",
    };
  }

  const { error: updateError } = await auth.supabase
    .from("service_requests")
    .update({
      status: "under_review",
      reviewed_by: auth.userId,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", existing.id)
    .eq("status", "pending");

  if (updateError) {
    return {
      success: false,
      message:
        updateError.message || "Could not transition request to Under Review.",
    };
  }

  revalidateStaffAndParishionerPaths(existing.id);

  return {
    success: true,
    message: "Request is now marked Under Review.",
  };
}

export async function reviewDocumentAction(
  rawInput: DocumentReviewInput
): Promise<StaffActionResult> {
  const auth = await requireStaffActor();
  if (!auth.ok) {
    return { success: false, message: auth.message };
  }

  const parsed = documentReviewSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      message:
        parsed.error.issues[0]?.message ?? "Invalid document review input.",
    };
  }

  const { error } = await auth.supabase
    .from("request_documents")
    .update({
      review_status: parsed.data.reviewStatus,
      remarks: parsed.data.remarks || null,
    })
    .eq("id", parsed.data.documentId)
    .eq("request_id", parsed.data.requestId);

  if (error) {
    return {
      success: false,
      message: error.message || "Could not update document review status.",
    };
  }

  revalidatePath("/staff/requests");
  revalidatePath(`/staff/requests/${parsed.data.requestId}`);

  const statusLabel =
    parsed.data.reviewStatus === "accepted"
      ? "Accepted"
      : parsed.data.reviewStatus === "rejected"
      ? "Rejected"
      : "Pending";

  return {
    success: true,
    message:
      parsed.data.reviewStatus === "pending"
        ? "Document review reset to Pending."
        : `Document marked as ${statusLabel}.`,
  };
}

export async function submitStaffDecisionAction(
  rawInput: StaffDecisionInput
): Promise<StaffActionResult> {
  const auth = await requireStaffActor();
  if (!auth.ok) {
    return { success: false, message: auth.message };
  }

  const parsed = staffDecisionSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      message:
        parsed.error.issues[0]?.message ?? "Please check your review details.",
    };
  }

  const { data: existing, error: fetchError } = await auth.supabase
    .from("service_requests")
    .select(
      "id, reference_no, user_id, submission_channel, walk_in_full_name, walk_in_email, queue_number, service_type, status, archived_at"
    )
    .eq("id", parsed.data.requestId)
    .single();

  if (fetchError || !existing || existing.archived_at) {
    return { success: false, message: "Service request not found." };
  }

  if (existing.status !== "pending" && existing.status !== "under_review") {
    return {
      success: false,
      message: `Requests with status "${existing.status.replace(/_/g, " ")}" can no longer be modified here.`,
    };
  }

  if (
    existing.submission_channel === "walk_in" &&
    parsed.data.decision === "return"
  ) {
    return {
      success: false,
      message:
        "Walk-in kiosk requests do not have an online account for re-upload. Verify details or complete directly at the parish counter, or decline with remarks.",
    };
  }

  const nowIso = new Date().toISOString();

  let approvalScheduleMeta: {
    claimDateIso: string;
    validUntilIso: string;
  } | null = null;

  // Enforce document rejection & SQL scheduling rules on the server before updating status
  if (parsed.data.decision === "approve") {
    const claimDateIso = parsed.data.claimDate!;
    const todayIso = getManilaTodayIso();

    const [docsRes, hoursRes, closedRes, settingRes] = await Promise.all([
      auth.supabase
        .from("request_documents")
        .select("label, review_status, uploaded_at")
        .eq("request_id", existing.id),
      auth.supabase
        .from("office_hours")
        .select(
          "day_of_week, day_name, is_open, open_time, close_time, break_start, break_end"
        ),
      auth.supabase
        .from("closed_dates")
        .select("closed_date, reason")
        .gte("closed_date", todayIso),
      auth.supabase
        .from("service_settings")
        .select("processing_working_days, ticket_validity_working_days")
        .eq("service_type", existing.service_type)
        .single(),
    ]);

    const docBlockReason = getDocumentApprovalBlockReason(docsRes.data ?? []);
    if (docBlockReason) {
      return {
        success: false,
        message: docBlockReason,
      };
    }

    const officeHours: OfficeHourRule[] = hoursRes.data ?? [];
    const closedDates: ClosedDateRule[] = closedRes.data ?? [];
    const processingWorkingDays =
      settingRes.data?.processing_working_days ??
      (isCertificateServiceType(existing.service_type as ServiceType) ? 3 : 0);
    const validityWorkingDays =
      settingRes.data?.ticket_validity_working_days ?? 7;

    const earliestDateIso = computeEarliestClaimDateIso(
      todayIso,
      processingWorkingDays,
      officeHours,
      closedDates
    );

    const check = validateClaimDateForRequest({
      claimDateIso,
      earliestDateIso,
      todayIso,
      officeHours,
      closedDates,
      processingWorkingDays,
    });

    if (!check.valid) {
      return {
        success: false,
        message: check.reason ?? "Selected claim date is not available.",
      };
    }

    const validUntilIso = computeTicketExpiryTimestamptz(
      claimDateIso,
      validityWorkingDays,
      officeHours,
      closedDates
    );

    approvalScheduleMeta = { claimDateIso, validUntilIso };
  }

  // DB state machine requires pending -> under_review before approved/returned/declined
  if (existing.status === "pending") {
    const { error: stepError } = await auth.supabase
      .from("service_requests")
      .update({
        status: "under_review",
        reviewed_by: auth.userId,
        reviewed_at: nowIso,
      })
      .eq("id", existing.id)
      .eq("status", "pending");

    if (stepError) {
      return {
        success: false,
        message:
          stepError.message || "Could not transition request to Under Review.",
      };
    }
  }

  const targetStatus =
    parsed.data.decision === "approve"
      ? "approved"
      : parsed.data.decision === "return"
      ? "returned"
      : "declined";

  const { error: updateError } = await auth.supabase
    .from("service_requests")
    .update({
      status: targetStatus,
      claim_date:
        parsed.data.decision === "approve" ? parsed.data.claimDate : null,
      ...(existing.submission_channel === "walk_in" &&
      parsed.data.decision === "decline"
        ? { queue_status: "skipped" as const }
        : {}),
      staff_remarks: parsed.data.staffRemarks?.trim() || null,
      reviewed_by: auth.userId,
      reviewed_at: nowIso,
    })
    .eq("id", existing.id)
    .eq("status", "under_review");

  if (updateError) {
    return {
      success: false,
      message: updateError.message || "Could not save your review decision.",
    };
  }

  // Generate single-use QR ticket immediately upon approval
  let issuedTicketCode: string | null = null;
  if (parsed.data.decision === "approve" && approvalScheduleMeta) {
    const ticketRes = await issueUniqueTicketRow({
      supabase: auth.supabase,
      requestId: existing.id,
      validUntilIso: approvalScheduleMeta.validUntilIso,
    });

    if (!ticketRes.ok) {
      revalidateStaffAndParishionerPaths(existing.id);
      return {
        success: true,
        message: `Request ${existing.reference_no} approved for ${approvalScheduleMeta.claimDateIso}, but QR ticket generation reported: ${ticketRes.message}. You can issue it from the request details page.`,
      };
    }

    issuedTicketCode = ticketRes.ticketCode;
  }

  // Send transactional status email via Resend (gracefully skipped if RESEND_API_KEY is unset)
  const requesterProfile = existing.user_id
    ? (
        await auth.supabase
          .from("profiles")
          .select("full_name, email")
          .eq("id", existing.user_id)
          .maybeSingle()
      ).data
    : existing.walk_in_email
    ? {
        full_name: existing.walk_in_full_name ?? "Walk-In Guest",
        email: existing.walk_in_email,
      }
    : null;

  if (requesterProfile?.email) {
    const serviceLabel = formatServiceTypeLabel(
      existing.service_type as ServiceType
    );

    if (
      parsed.data.decision === "approve" &&
      approvalScheduleMeta &&
      issuedTicketCode
    ) {
      await notifyRequestApproved({
        to: requesterProfile.email,
        fullName: requesterProfile.full_name,
        referenceNo: existing.reference_no,
        serviceLabel,
        claimDateLabel: formatReadableDate(approvalScheduleMeta.claimDateIso),
        ticketCode: issuedTicketCode,
        validUntilLabel: formatManilaTimestamp(
          approvalScheduleMeta.validUntilIso
        ),
      });
    } else if (parsed.data.decision === "return") {
      const requiresDocumentUpload = isCertificateServiceType(
        existing.service_type as ServiceType
      );
      await notifyRequestReturned({
        to: requesterProfile.email,
        fullName: requesterProfile.full_name,
        referenceNo: existing.reference_no,
        serviceLabel,
        requiresDocumentUpload,
        remarks:
          parsed.data.staffRemarks?.trim() ||
          (requiresDocumentUpload
            ? "Please review and re-upload your requirement document."
            : "Please review and update your Mass Intention details."),
      });
    } else if (parsed.data.decision === "decline") {
      await notifyRequestDeclined({
        to: requesterProfile.email,
        fullName: requesterProfile.full_name,
        referenceNo: existing.reference_no,
        serviceLabel,
        remarks:
          parsed.data.staffRemarks?.trim() ||
          "Please coordinate with the parish office for details.",
      });
    }
  }

  revalidateStaffAndParishionerPaths(existing.id);

  if (parsed.data.decision === "approve") {
    return {
      success: true,
      message: `Request ${existing.reference_no} approved! Claim Date: ${parsed.data.claimDate} · QR Ticket ${issuedTicketCode} issued.`,
    };
  }

  if (parsed.data.decision === "return") {
    const isCert = isCertificateServiceType(
      existing.service_type as ServiceType
    );
    return {
      success: true,
      message: isCert
        ? `Request ${existing.reference_no} returned to the parishioner for document re-upload.`
        : `Request ${existing.reference_no} returned to the parishioner for Mass intention updates.`,
    };
  }

  return {
    success: true,
    message: `Request ${existing.reference_no} has been declined with remarks.`,
  };
}

export async function ensureTicketForApprovedRequestAction(
  requestId: string
): Promise<StaffActionResult> {
  const auth = await requireStaffActor();
  if (!auth.ok) {
    return { success: false, message: auth.message };
  }

  const parsedId = z.string().uuid("Invalid request ID.").safeParse(requestId);
  if (!parsedId.success) {
    return { success: false, message: "Invalid request reference." };
  }

  const { data: reqRow, error: reqError } = await auth.supabase
    .from("service_requests")
    .select("id, reference_no, service_type, status, claim_date, archived_at")
    .eq("id", parsedId.data)
    .single();

  if (reqError || !reqRow || reqRow.archived_at) {
    return { success: false, message: "Service request not found." };
  }

  if (reqRow.status !== "approved" || !reqRow.claim_date) {
    return {
      success: false,
      message:
        "Tickets can only be issued for approved requests with a scheduled claim date.",
    };
  }

  const todayIso = getManilaTodayIso();
  const [hoursRes, closedRes, settingRes] = await Promise.all([
    auth.supabase
      .from("office_hours")
      .select(
        "day_of_week, day_name, is_open, open_time, close_time, break_start, break_end"
      ),
    auth.supabase
      .from("closed_dates")
      .select("closed_date, reason")
      .gte("closed_date", todayIso),
    auth.supabase
      .from("service_settings")
      .select("ticket_validity_working_days")
      .eq("service_type", reqRow.service_type)
      .single(),
  ]);

  const validUntilIso = computeTicketExpiryTimestamptz(
    reqRow.claim_date,
    settingRes.data?.ticket_validity_working_days ?? 7,
    hoursRes.data ?? [],
    closedRes.data ?? []
  );

  const issued = await issueUniqueTicketRow({
    supabase: auth.supabase,
    requestId: reqRow.id,
    validUntilIso,
  });

  if (!issued.ok) {
    return { success: false, message: issued.message };
  }

  revalidateStaffAndParishionerPaths(reqRow.id);

  return {
    success: true,
    message: `QR Ticket ${issued.ticketCode} is active for ${reqRow.reference_no}.`,
  };
}
