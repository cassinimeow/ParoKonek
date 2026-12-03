"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { validateAndPrepareMassIntentionItems } from "@/lib/supabase/mass-intention-validation";
import { createClient } from "@/lib/supabase/server";
import { notifyRequestCompleted } from "@/lib/email/resend";
import {
  computeEndOfManilaDayUnixSeconds,
  getActiveKioskDeviceFromCookies,
  isCurrentRequestHttps,
  isRequestHostAllowedForKiosk,
  KIOSK_DEVICE_COOKIE,
  signKioskDeviceToken,
  type KioskDeviceMode,
} from "@/lib/utils/kiosk-device";
import {
  formatManilaTimestamp,
  formatRequestStatus,
  formatServiceTypeLabel,
  isCertificateServiceType,
  isTicketPastValidUntil,
} from "@/lib/utils/requests-display";
import { getManilaTodayIso } from "@/lib/utils/scheduling";
import { parseCertificateDetailsPayload } from "@/lib/validations/requests";
import {
  onlineClaimCheckInSchema,
  walkInCertificateSubmissionSchema,
  walkInCounterCompleteSchema,
  walkInMassIntentionSubmissionSchema,
  walkInQueueActionSchema,
  type OnlineClaimCheckInInput,
  type WalkInCertificateSubmissionInput,
  type WalkInCounterCompleteInput,
  type WalkInMassIntentionSubmissionInput,
  type WalkInQueueActionInput,
} from "@/lib/validations/walk-in";
import type { Json, QueueStatus, ServiceType, UserRole } from "@/types/database";

export interface WalkInQueueSlip {
  requestId: string;
  referenceNo: string;
  queueNumber: string;
  queueDate: string;
  serviceType: ServiceType;
  serviceLabel: string;
  requesterName: string;
  submittedAtManila: string;
  intentionCount?: number;
  submissionChannel?: "online" | "walk_in";
  alreadyQueued?: boolean;
  claimDate?: string | null;
  isBeforeClaimDate?: boolean;
}

/**
 * Masks full names on shared kiosk check-in slips (e.g., "Maria Clara Santos" -> "Maria S.")
 * to uphold RA 10173 data minimization on public parish kiosk screens.
 */
function maskRequesterNameForKiosk(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "Parishioner";
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1][0]?.toUpperCase() ?? ""}.`;
}

export interface WalkInSubmitResult {
  success: boolean;
  message: string;
  slip?: WalkInQueueSlip;
}

export interface WalkInStaffActionResult {
  success: boolean;
  message: string;
  queueNumber?: string | null;
}

function revalidateWalkInPaths(requestId?: string): void {
  revalidatePath("/queue-display");
  revalidatePath("/staff");
  revalidatePath("/staff/requests");
  if (requestId) {
    revalidatePath(`/staff/requests/${requestId}`);
  }
  revalidatePath("/staff/reports");
  revalidatePath("/staff/audit-logs");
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

async function tryWriteWalkInAuditLog(params: {
  actorId: string | null;
  action: string;
  entityId: string;
  oldStatus?: string | null;
  newStatus?: string | null;
  metadata?: Json;
}): Promise<void> {
  try {
    const adminClient = createAdminClient();
    if (!adminClient) return;

    await adminClient.from("audit_logs").insert({
      actor_id: params.actorId,
      action: params.action,
      entity: "service_requests",
      entity_id: params.entityId,
      old_status: params.oldStatus ?? null,
      new_status: params.newStatus ?? null,
      metadata: params.metadata ?? {},
    });
  } catch (err) {
    console.warn("Walk-in audit log skipped:", err);
  }
}

async function isCallerAuthorizedForWalkInSubmission(): Promise<
  { ok: true } | { ok: false; message: string }
> {
  if (!(await isRequestHostAllowedForKiosk())) {
    return {
      ok: false,
      message:
        "Walk-in kiosk submissions are only available on the authorized parish office domain.",
    };
  }

  const device = await getActiveKioskDeviceFromCookies("kiosk");
  if (device) {
    return { ok: true };
  }

  const staffAuth = await requireStaffActor();
  if (staffAuth.ok) {
    return { ok: true };
  }

  return {
    ok: false,
    message:
      "Unauthorized: Walk-in requests can only be submitted from an activated Parish Office kiosk or by parish staff.",
  };
}

export interface ActivateKioskDeviceResult {
  success: boolean;
  message: string;
  redirectTo?: string;
}

/**
 * Authorizes the current browser/tablet as a Parish Office Walk-In Kiosk or TV
 * Queue Monitor until midnight (Asia/Manila) via an HttpOnly HMAC-SHA256 cookie,
 * then signs out the activating staff account so visitors retain zero staff access.
 */
export async function activateKioskDeviceAction(
  mode: KioskDeviceMode
): Promise<ActivateKioskDeviceResult> {
  if (mode !== "kiosk" && mode !== "tv") {
    return { success: false, message: "Invalid device mode requested." };
  }

  const auth = await requireStaffActor();
  if (!auth.ok) {
    return { success: false, message: auth.message };
  }

  if (!(await isRequestHostAllowedForKiosk())) {
    return {
      success: false,
      message:
        "Switch to the configured parish office kiosk domain before activating kiosk mode on this device.",
    };
  }

  const { data: profile } = await auth.supabase
    .from("profiles")
    .select("full_name")
    .eq("id", auth.userId)
    .maybeSingle();

  const todayIso = getManilaTodayIso();
  const exp = computeEndOfManilaDayUnixSeconds(todayIso);
  const token = signKioskDeviceToken({
    mode,
    activatedBy: auth.userId,
    activatedByName: profile?.full_name?.trim() || "Parish Staff",
    issuedDate: todayIso,
    exp,
  });

  if (!token) {
    return {
      success: false,
      message:
        "Kiosk signing secret is not configured on the server (set KIOSK_TOKEN_SECRET or SUPABASE_SERVICE_ROLE_KEY).",
    };
  }

  try {
    const adminClient = createAdminClient();
    if (adminClient) {
      await adminClient.from("audit_logs").insert({
        actor_id: auth.userId,
        action:
          mode === "kiosk" ? "kiosk_device_activated" : "tv_device_activated",
        entity: "kiosk_devices",
        entity_id: auth.userId,
        metadata: { mode, queue_date: todayIso },
      });
    }
  } catch (err) {
    console.warn("Device activation audit skipped:", err);
  }

  // Clear the activating staff session locally BEFORE writing the kiosk/TV device cookie
  await auth.supabase.auth.signOut({ scope: "local" });

  const cookieStore = await cookies();
  cookieStore.set(KIOSK_DEVICE_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: await isCurrentRequestHttps(),
    path: "/",
    maxAge: Math.max(60, exp - Math.floor(Date.now() / 1000)),
  });

  revalidatePath("/walk-in");
  revalidatePath("/queue-display");

  return {
    success: true,
    redirectTo: mode === "kiosk" ? "/walk-in" : "/queue-display",
    message:
      mode === "kiosk"
        ? "This device is now locked into Parish Office Walk-In Kiosk Mode for today."
        : "This device is now locked into Parish Office TV Display Mode for today.",
  };
}

export async function deactivateKioskDeviceAction(): Promise<{
  success: boolean;
  message: string;
}> {
  const cookieStore = await cookies();
  cookieStore.delete(KIOSK_DEVICE_COOKIE);
  revalidatePath("/walk-in");
  revalidatePath("/queue-display");
  return {
    success: true,
    message: "Device kiosk/TV authorization cleared.",
  };
}

export async function submitWalkInCertificateAction(
  rawInput: WalkInCertificateSubmissionInput
): Promise<WalkInSubmitResult> {
  const authCheck = await isCallerAuthorizedForWalkInSubmission();
  if (!authCheck.ok) {
    return { success: false, message: authCheck.message };
  }

  const parsed = walkInCertificateSubmissionSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      message:
        parsed.error.issues[0]?.message ?? "Please check your walk-in form details.",
    };
  }

  const payloadResult = parseCertificateDetailsPayload(
    parsed.data.serviceType,
    parsed.data.details
  );
  if (!payloadResult.success) {
    return { success: false, message: payloadResult.message };
  }

  const adminClient = createAdminClient();
  if (!adminClient) {
    return {
      success: false,
      message: "Walk-in service configuration is currently unavailable.",
    };
  }

  const serviceLabel = formatServiceTypeLabel(parsed.data.serviceType);
  const { data: settingRow } = await adminClient
    .from("service_settings")
    .select("is_accepting_requests")
    .eq("service_type", parsed.data.serviceType)
    .maybeSingle();

  if (settingRow && !settingRow.is_accepting_requests) {
    return {
      success: false,
      message: `${serviceLabel} requests are currently paused by the parish office.`,
    };
  }

  const { data: inserted, error: insertError } = await adminClient
    .from("service_requests")
    .insert({
      user_id: null,
      submission_channel: "walk_in",
      walk_in_full_name: parsed.data.guest.fullName,
      walk_in_contact_number: parsed.data.guest.contactNumber,
      walk_in_email: parsed.data.guest.email?.trim() || null,
      queue_status: "waiting",
      service_type: parsed.data.serviceType,
      status: "pending",
      form_payload: {
        ...payloadResult.payload,
        submission_channel: "walk_in",
        physical_id_at_counter: true,
      },
    })
    .select("id, reference_no, queue_number, queue_date, created_at")
    .single();

  if (insertError || !inserted || !inserted.queue_number || !inserted.queue_date) {
    return {
      success: false,
      message:
        insertError?.message ??
        `Could not create walk-in ${serviceLabel} request.`,
    };
  }

  revalidateWalkInPaths(inserted.id);

  return {
    success: true,
    message: `Walk-in request ${inserted.reference_no} submitted! Queue number ${inserted.queue_number} is ready.`,
    slip: {
      requestId: inserted.id,
      referenceNo: inserted.reference_no,
      queueNumber: inserted.queue_number,
      queueDate: inserted.queue_date,
      serviceType: parsed.data.serviceType,
      serviceLabel,
      requesterName: parsed.data.guest.fullName,
      submittedAtManila: formatManilaTimestamp(inserted.created_at),
    },
  };
}

export async function submitWalkInMassIntentionAction(
  rawInput: WalkInMassIntentionSubmissionInput
): Promise<WalkInSubmitResult> {
  const authCheck = await isCallerAuthorizedForWalkInSubmission();
  if (!authCheck.ok) {
    return { success: false, message: authCheck.message };
  }

  const parsed = walkInMassIntentionSubmissionSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      message:
        parsed.error.issues[0]?.message ?? "Please check your walk-in Mass Intention details.",
    };
  }

  const adminClient = createAdminClient();
  if (!adminClient) {
    return {
      success: false,
      message: "Walk-in service configuration is currently unavailable.",
    };
  }

  const validated = await validateAndPrepareMassIntentionItems(
    adminClient,
    parsed.data.items,
    true
  );
  if (!validated.ok) {
    return { success: false, message: validated.message };
  }

  const items = parsed.data.items;
  const firstItem = items[0];
  const enrichedItems = validated.enrichedItems;

  const { data: insertedRequest, error: insertError } = await adminClient
    .from("service_requests")
    .insert({
      user_id: null,
      submission_channel: "walk_in",
      walk_in_full_name: parsed.data.guest.fullName,
      walk_in_contact_number: parsed.data.guest.contactNumber,
      walk_in_email: parsed.data.guest.email?.trim() || null,
      queue_status: "waiting",
      service_type: "mass_intention",
      status: "pending",
      mass_schedule_id: firstItem.massScheduleId,
      mass_date: firstItem.massDate,
      form_payload: {
        submission_channel: "walk_in",
        intention_type: firstItem.intentionType,
        intention_names: firstItem.intentionNames,
        additional_notes: firstItem.additionalNotes ?? "",
        item_count: enrichedItems.length,
        items: enrichedItems,
      },
    })
    .select("id, reference_no, queue_number, queue_date, created_at")
    .single();

  if (
    insertError ||
    !insertedRequest ||
    !insertedRequest.queue_number ||
    !insertedRequest.queue_date
  ) {
    return {
      success: false,
      message:
        insertError?.message ?? "Could not submit your walk-in Mass Intention.",
    };
  }

  const { error: itemsInsertError } = await adminClient
    .from("mass_intention_items")
    .insert(
      items.map((item, idx) => ({
        request_id: insertedRequest.id,
        sort_index: idx,
        intention_type: item.intentionType,
        intention_names: item.intentionNames,
        mass_date: item.massDate,
        mass_schedule_id: item.massScheduleId,
        additional_notes: item.additionalNotes ?? "",
      }))
    );

  if (itemsInsertError) {
    await adminClient
      .from("service_requests")
      .update({
        status: "cancelled",
        archived_at: new Date().toISOString(),
      })
      .eq("id", insertedRequest.id);

    return {
      success: false,
      message:
        itemsInsertError.message ||
        "One of the selected Mass schedules is unavailable or at capacity.",
    };
  }

  revalidateWalkInPaths(insertedRequest.id);

  return {
    success: true,
    message:
      items.length === 1
        ? `Walk-in Mass Intention ${insertedRequest.reference_no} queued (${insertedRequest.queue_number}).`
        : `${items.length} Mass Intentions queued under ${insertedRequest.reference_no} (${insertedRequest.queue_number}).`,
    slip: {
      requestId: insertedRequest.id,
      referenceNo: insertedRequest.reference_no,
      queueNumber: insertedRequest.queue_number,
      queueDate: insertedRequest.queue_date,
      serviceType: "mass_intention",
      serviceLabel: "Mass Intention",
      requesterName: parsed.data.guest.fullName,
      submittedAtManila: formatManilaTimestamp(insertedRequest.created_at),
      intentionCount: items.length,
    },
  };
}

export async function checkInOnlineClaimAction(
  rawInput: OnlineClaimCheckInInput
): Promise<WalkInSubmitResult> {
  const authCheck = await isCallerAuthorizedForWalkInSubmission();
  if (!authCheck.ok) {
    return { success: false, message: authCheck.message };
  }

  const parsed = onlineClaimCheckInSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      message:
        parsed.error.issues[0]?.message ??
        "Please enter a valid QR ticket code or reference number.",
    };
  }

  const adminClient = createAdminClient();
  if (!adminClient) {
    return {
      success: false,
      message: "Kiosk service configuration is currently unavailable.",
    };
  }

  const code = parsed.data.code;
  const { data: ticketByCode } = await adminClient
    .from("tickets")
    .select("id, request_id, ticket_code, status, valid_until")
    .eq("ticket_code", code)
    .maybeSingle();

  let requestRow:
    | {
        id: string;
        reference_no: string;
        user_id: string | null;
        submission_channel: "online" | "walk_in";
        service_type: ServiceType;
        status: "pending" | "under_review" | "returned" | "approved" | "completed" | "declined" | "expired" | "cancelled";
        claim_date: string | null;
        archived_at: string | null;
      }
    | null = null;

  let ticketRow = ticketByCode ?? null;

  if (ticketRow) {
    const { data: reqData } = await adminClient
      .from("service_requests")
      .select(
        "id, reference_no, user_id, submission_channel, service_type, status, claim_date, archived_at"
      )
      .eq("id", ticketRow.request_id)
      .maybeSingle();
    requestRow = reqData ?? null;
  } else {
    const { data: reqData } = await adminClient
      .from("service_requests")
      .select(
        "id, reference_no, user_id, submission_channel, service_type, status, claim_date, archived_at"
      )
      .eq("reference_no", code)
      .maybeSingle();
    requestRow = reqData ?? null;

    if (requestRow) {
      const { data: latestTicket } = await adminClient
        .from("tickets")
        .select("id, request_id, ticket_code, status, valid_until")
        .eq("request_id", requestRow.id)
        .order("issued_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      ticketRow = latestTicket ?? null;
    }
  }

  if (!requestRow || requestRow.archived_at) {
    return {
      success: false,
      message:
        "No matching request found for that QR ticket code or reference number.",
    };
  }

  if (requestRow.submission_channel === "walk_in") {
    return {
      success: false,
      message:
        "Walk-in requests already receive a counter queue number upon submission.",
    };
  }

  if (requestRow.status === "completed" || ticketRow?.status === "used") {
    return {
      success: false,
      message: `Request ${requestRow.reference_no} has already been claimed and marked Completed.`,
    };
  }

  if (
    requestRow.status === "expired" ||
    ticketRow?.status === "expired" ||
    (ticketRow && isTicketPastValidUntil(ticketRow.valid_until))
  ) {
    return {
      success: false,
      message: `The QR claim pass for ${requestRow.reference_no} has expired. Please submit a new online request or inquire at the desk.`,
    };
  }

  if (requestRow.status !== "approved") {
    return {
      success: false,
      message: `Request ${requestRow.reference_no} is currently ${formatRequestStatus(
        requestRow.status
      )}. Only Approved requests with an active QR pass can join the claiming queue.`,
    };
  }

  if (!ticketRow || ticketRow.status !== "active") {
    return {
      success: false,
      message: `No active QR claim pass found for ${requestRow.reference_no}. Please ask parish staff for assistance.`,
    };
  }

  const { data: enqueueRaw, error: enqueueError } = await adminClient.rpc(
    "enqueue_online_claim_request",
    { p_request_id: requestRow.id }
  );

  if (enqueueError || !enqueueRaw || typeof enqueueRaw !== "object") {
    const missingRpc =
      enqueueError?.code === "42883" ||
      Boolean(enqueueError?.message?.toLowerCase().includes("enqueue_online_claim_request"));
    return {
      success: false,
      message: missingRpc
        ? "Online claim queue setup requires the latest database migration (`npm run db:push`)."
        : enqueueError?.message ||
          "Could not issue a claim queue number right now. Please ask parish staff.",
    };
  }

  const enqueueResult = enqueueRaw as {
    queue_number?: string;
    queue_date?: string;
    already_queued?: boolean;
  };
  const queueNumber = enqueueResult.queue_number;
  const queueDate = enqueueResult.queue_date ?? getManilaTodayIso();
  if (!queueNumber) {
    return {
      success: false,
      message: "Could not allocate a queue number for this claim.",
    };
  }

  let maskedName = "Parishioner";
  if (requestRow.user_id) {
    const { data: profileRow } = await adminClient
      .from("profiles")
      .select("full_name")
      .eq("id", requestRow.user_id)
      .maybeSingle();
    if (profileRow?.full_name) {
      maskedName = maskRequesterNameForKiosk(profileRow.full_name);
    }
  }

  await tryWriteWalkInAuditLog({
    actorId: null,
    action: "online_claim_checked_in",
    entityId: requestRow.id,
    newStatus: "waiting",
    metadata: {
      reference_no: requestRow.reference_no,
      ticket_code: ticketRow.ticket_code,
      queue_number: queueNumber,
      already_queued: Boolean(enqueueResult.already_queued),
    },
  });

  revalidateWalkInPaths(requestRow.id);
  revalidatePath("/staff/scanner");
  revalidatePath("/ticket");

  const isBeforeClaimDate = Boolean(
    requestRow.claim_date && queueDate < requestRow.claim_date
  );
  const serviceLabel = formatServiceTypeLabel(requestRow.service_type);

  return {
    success: true,
    message: enqueueResult.already_queued
      ? `You already have today's queue number ${queueNumber} for ${requestRow.reference_no}.`
      : `Checked in! Your claim queue number is ${queueNumber} (${requestRow.reference_no}).`,
    slip: {
      requestId: requestRow.id,
      referenceNo: requestRow.reference_no,
      queueNumber,
      queueDate,
      serviceType: requestRow.service_type,
      serviceLabel,
      requesterName: maskedName,
      submittedAtManila: formatManilaTimestamp(new Date().toISOString()),
      submissionChannel: "online",
      alreadyQueued: Boolean(enqueueResult.already_queued),
      claimDate: requestRow.claim_date,
      isBeforeClaimDate,
    },
  };
}

export async function clearKioskGuestSessionAction(): Promise<{ cleared: boolean }> {
  try {
    const supabase = await createClient();
    if (!supabase) return { cleared: false };

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { cleared: false };

    const { data: profile } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    // Never terminate an active staff/admin session sharing the workstation browser
    if (profile?.role === "staff" || profile?.role === "admin") {
      return { cleared: false };
    }

    await supabase.auth.signOut({ scope: "local" });
    return { cleared: true };
  } catch {
    return { cleared: false };
  }
}

async function applyQueueStatusTransition(params: {
  supabase: NonNullable<Awaited<ReturnType<typeof createClient>>>;
  actorId: string;
  requestId: string;
  nextQueueStatus: Extract<QueueStatus, "waiting" | "now_serving" | "skipped">;
}): Promise<WalkInStaffActionResult> {
  const { supabase, actorId, requestId, nextQueueStatus } = params;

  const { data: existing, error: fetchError } = await supabase
    .from("service_requests")
    .select(
      "id, reference_no, submission_channel, status, queue_number, queue_status, archived_at"
    )
    .eq("id", requestId)
    .single();

  if (fetchError || !existing || existing.archived_at) {
    return { success: false, message: "Queued request not found." };
  }

  if (!existing.queue_number || !existing.queue_status) {
    return {
      success: false,
      message: "Queue actions apply only to requests checked into today's counter queue.",
    };
  }

  if (
    existing.status === "completed" ||
    existing.status === "declined" ||
    existing.status === "expired" ||
    existing.status === "cancelled"
  ) {
    return {
      success: false,
      message: `Cannot change queue status because request ${existing.reference_no} is already ${existing.status}.`,
    };
  }

  const nowIso = new Date().toISOString();
  const updatePayload: {
    queue_status: QueueStatus;
    called_at?: string;
    status?: "under_review";
    reviewed_by?: string;
    reviewed_at?: string;
  } = {
    queue_status: nextQueueStatus,
  };

  if (nextQueueStatus === "now_serving") {
    updatePayload.called_at = nowIso;
    if (existing.status === "pending") {
      updatePayload.status = "under_review";
      updatePayload.reviewed_by = actorId;
      updatePayload.reviewed_at = nowIso;
    }
  }

  const { error: updateError } = await supabase
    .from("service_requests")
    .update(updatePayload)
    .eq("id", existing.id);

  if (updateError) {
    return {
      success: false,
      message: updateError.message || "Could not update walk-in queue status.",
    };
  }

  const actionName =
    nextQueueStatus === "now_serving"
      ? "walk_in_called"
      : nextQueueStatus === "skipped"
      ? "walk_in_skipped"
      : "walk_in_requeued";

  await tryWriteWalkInAuditLog({
    actorId,
    action: actionName,
    entityId: existing.id,
    oldStatus: existing.queue_status,
    newStatus: nextQueueStatus,
    metadata: {
      reference_no: existing.reference_no,
      queue_number: existing.queue_number,
    },
  });

  revalidateWalkInPaths(existing.id);

  return {
    success: true,
    queueNumber: existing.queue_number,
    message:
      nextQueueStatus === "now_serving"
        ? `Now calling queue number ${existing.queue_number} (${existing.reference_no}).`
        : nextQueueStatus === "skipped"
        ? `Queue number ${existing.queue_number} marked as Skipped.`
        : `Queue number ${existing.queue_number} returned to Waiting.`,
  };
}

export async function updateWalkInQueueStatusAction(
  rawInput: WalkInQueueActionInput
): Promise<WalkInStaffActionResult> {
  const auth = await requireStaffActor();
  if (!auth.ok) {
    return { success: false, message: auth.message };
  }

  const parsed = walkInQueueActionSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Invalid queue action input.",
    };
  }

  return applyQueueStatusTransition({
    supabase: auth.supabase,
    actorId: auth.userId,
    requestId: parsed.data.requestId,
    nextQueueStatus: parsed.data.queueStatus,
  });
}

export async function callNextWalkInAction(): Promise<WalkInStaffActionResult> {
  const auth = await requireStaffActor();
  if (!auth.ok) {
    return { success: false, message: auth.message };
  }

  const todayIso = getManilaTodayIso();
  const { data: nextRow, error } = await auth.supabase
    .from("service_requests")
    .select("id")
    .eq("queue_date", todayIso)
    .eq("queue_status", "waiting")
    .in("status", ["pending", "under_review", "approved"])
    .is("archived_at", null)
    .order("queue_seq", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (error) {
    return {
      success: false,
      message: error.message || "Could not look up next queued request.",
    };
  }

  if (!nextRow) {
    return {
      success: false,
      message: "No waiting guests remaining in today's counter queue.",
    };
  }

  return applyQueueStatusTransition({
    supabase: auth.supabase,
    actorId: auth.userId,
    requestId: nextRow.id,
    nextQueueStatus: "now_serving",
  });
}

export async function completeWalkInRequestAction(
  rawInput: WalkInCounterCompleteInput
): Promise<WalkInStaffActionResult> {
  const auth = await requireStaffActor();
  if (!auth.ok) {
    return { success: false, message: auth.message };
  }

  const parsed = walkInCounterCompleteSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Invalid counter completion input.",
    };
  }

  const { data: existing, error: fetchError } = await auth.supabase
    .from("service_requests")
    .select(
      "id, reference_no, service_type, status, submission_channel, walk_in_full_name, walk_in_email, queue_number, claim_date, archived_at"
    )
    .eq("id", parsed.data.requestId)
    .single();

  if (fetchError || !existing || existing.archived_at) {
    return { success: false, message: "Walk-in service request not found." };
  }

  if (existing.submission_channel !== "walk_in") {
    return {
      success: false,
      message:
        "Counter completion without QR scanning applies only to Walk-In requests.",
    };
  }

  if (
    existing.status === "completed" ||
    existing.status === "declined" ||
    existing.status === "expired" ||
    existing.status === "cancelled"
  ) {
    return {
      success: false,
      message: `Request ${existing.reference_no} is already ${existing.status}.`,
    };
  }

  const isCert = isCertificateServiceType(existing.service_type);
  if (isCert && !parsed.data.physicalIdVerified) {
    return {
      success: false,
      message:
        "Please confirm that you inspected the guest's valid physical ID at the counter.",
    };
  }

  const todayIso = getManilaTodayIso();
  const nowIso = new Date().toISOString();
  const trimmedRemarks = parsed.data.staffRemarks?.trim() || null;

  // Step through allowed status state machine cleanly:
  // pending -> under_review -> approved -> completed
  let currentStatus = existing.status;

  if (currentStatus === "pending") {
    const { error: e1 } = await auth.supabase
      .from("service_requests")
      .update({
        status: "under_review",
        reviewed_by: auth.userId,
        reviewed_at: nowIso,
      })
      .eq("id", existing.id)
      .eq("status", "pending");

    if (e1) {
      return {
        success: false,
        message: e1.message || "Could not transition walk-in request for completion.",
      };
    }
    currentStatus = "under_review";
  }

  if (currentStatus === "under_review") {
    const { error: e2 } = await auth.supabase
      .from("service_requests")
      .update({
        status: "approved",
        claim_date: existing.claim_date ?? todayIso,
        staff_remarks: trimmedRemarks,
        reviewed_by: auth.userId,
        reviewed_at: nowIso,
      })
      .eq("id", existing.id)
      .eq("status", "under_review");

    if (e2) {
      return {
        success: false,
        message: e2.message || "Could not approve walk-in request at counter.",
      };
    }
    currentStatus = "approved";
  }

  const { error: completeError } = await auth.supabase
    .from("service_requests")
    .update({
      status: "completed",
      queue_status: "completed",
      counter_amount_received: parsed.data.amountReceived ?? null,
      counter_completed_by: auth.userId,
      counter_completed_at: nowIso,
      ...(trimmedRemarks ? { staff_remarks: trimmedRemarks } : {}),
    })
    .eq("id", existing.id)
    .eq("status", "approved");

  if (completeError) {
    return {
      success: false,
      message:
        completeError.message || "Could not complete walk-in request at counter.",
    };
  }

  await tryWriteWalkInAuditLog({
    actorId: auth.userId,
    action: "walk_in_completed_at_counter",
    entityId: existing.id,
    oldStatus: existing.status,
    newStatus: "completed",
    metadata: {
      reference_no: existing.reference_no,
      queue_number: existing.queue_number,
      physical_id_verified: parsed.data.physicalIdVerified,
      amount_received: parsed.data.amountReceived ?? null,
    },
  });

  if (existing.walk_in_email) {
    await notifyRequestCompleted({
      to: existing.walk_in_email,
      fullName: existing.walk_in_full_name ?? "Walk-In Guest",
      referenceNo: existing.reference_no,
      serviceLabel: formatServiceTypeLabel(existing.service_type),
      ticketCode: existing.queue_number ?? "WALK-IN",
      amountReceived: parsed.data.amountReceived ?? null,
    });
  }

  revalidateWalkInPaths(existing.id);

  return {
    success: true,
    queueNumber: existing.queue_number,
    message: `Walk-in ${existing.queue_number ?? ""} (${existing.reference_no}) verified & completed at counter.`,
  };
}
