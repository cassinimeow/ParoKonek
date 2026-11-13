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
  getManilaTodayIso,
  validateClaimDateForRequest,
} from "@/lib/utils/scheduling";
import type { UserRole } from "@/types/database";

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

  if (
    error ||
    !profile ||
    (profile.role !== "staff" && profile.role !== "admin")
  ) {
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
  revalidatePath("/staff/audit-logs");
  revalidatePath("/home");
  revalidatePath("/services");
  revalidatePath("/ticket");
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

  revalidatePath(`/staff/requests/${parsed.data.requestId}`);

  return {
    success: true,
    message: `Document marked as ${parsed.data.reviewStatus}.`,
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
    .select("id, reference_no, service_type, status, archived_at")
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

  const nowIso = new Date().toISOString();

  // Enforce SQL scheduling rules on the server before updating status
  if (parsed.data.decision === "approve") {
    const claimDateIso = parsed.data.claimDate!;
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
        .select("processing_working_days")
        .eq("service_type", existing.service_type)
        .single(),
    ]);

    const officeHours = hoursRes.data ?? [];
    const closedDates = closedRes.data ?? [];
    const processingWorkingDays =
      settingRes.data?.processing_working_days ??
      (existing.service_type === "baptismal_cert" ? 3 : 0);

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

  revalidateStaffAndParishionerPaths(existing.id);

  if (parsed.data.decision === "approve") {
    return {
      success: true,
      message: `Request ${existing.reference_no} approved! Scheduled claim date: ${parsed.data.claimDate}.`,
    };
  }

  if (parsed.data.decision === "return") {
    return {
      success: true,
      message: `Request ${existing.reference_no} returned to the parishioner for document re-upload.`,
    };
  }

  return {
    success: true,
    message: `Request ${existing.reference_no} has been declined with remarks.`,
  };
}
