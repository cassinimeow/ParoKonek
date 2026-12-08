"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { recordLoginAttempt } from "@/lib/supabase/login-attempts";
import { validateAndPrepareMassIntentionItems } from "@/lib/supabase/mass-intention-validation";
import { createClient } from "@/lib/supabase/server";
import {
  getCurrentVerifiedSessionId,
  markOtherSessionsRevoked,
  recordOrTouchUserSession,
} from "@/lib/supabase/user-sessions";
import {
  massIntentionBatchSchema,
  profileUpdateSchema,
  changeMpinSchema,
  validateAndBuildCertificateBatchPayload,
  validateDocumentFile,
  type MassIntentionBatchInput,
  type MassIntentionInput,
  type MassIntentionItemInput,
  type ProfileUpdateInput,
  type ChangeMpinInput,
} from "@/lib/validations/requests";
import {
  deriveLegacySupabasePasswordFromMpin,
  deriveSupabasePasswordFromMpin,
  isMpinPepperConfigured,
} from "@/lib/utils/mpin";
import { formatServiceTypeLabel } from "@/lib/utils/requests-display";
import { notifyRequestSubmitted } from "@/lib/email/resend";
import type { ServiceType } from "@/types/database";

export type CertificateServiceType = Exclude<ServiceType, "mass_intention">;

const CERTIFICATE_SERVICE_TYPE_SET = new Set<string>([
  "baptismal_cert",
  "first_communion_cert",
  "confirmation_cert",
  "good_moral_cert",
  "permission_cert",
  "no_record_cert",
]);

export interface ActionResult {
  success: boolean;
  message: string;
  requestId?: string;
}

function sanitizeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 80);
}

function formDataToRawCertificateEntry(
  formData: FormData
): Record<string, string | undefined> {
  const keys = [
    "baptizedFullName",
    "approximateBaptismDate",
    "subjectFullName",
    "sacramentDate",
    "schoolOrProgram",
    "sponsorNames",
    "birthDate",
    "parishAddress",
    "yearsInParish",
    "targetSacrament",
    "receivingParish",
    "targetDate",
    "recordScope",
    "fatherName",
    "motherName",
    "purpose",
  ] as const;
  const entry: Record<string, string | undefined> = {};
  for (const key of keys) {
    const val = formData.get(key);
    if (typeof val === "string") {
      entry[key] = val;
    }
  }
  return entry;
}

function parseCertificateEntriesFromFormData(
  serviceType: CertificateServiceType,
  formData: FormData
) {
  const entriesJson = formData.get("entriesJson");
  if (typeof entriesJson === "string" && entriesJson.trim().length > 0) {
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(entriesJson);
    } catch {
      return {
        success: false as const,
        message: "Invalid certificate entries payload.",
      };
    }
    return validateAndBuildCertificateBatchPayload(serviceType, parsedJson);
  }

  return validateAndBuildCertificateBatchPayload(serviceType, [
    formDataToRawCertificateEntry(formData),
  ]);
}

export async function submitCertificateRequestAction(
  serviceType: CertificateServiceType,
  formData: FormData
): Promise<ActionResult> {
  if (!CERTIFICATE_SERVICE_TYPE_SET.has(serviceType)) {
    return { success: false, message: "Unsupported certificate service type." };
  }

  const supabase = await createClient();
  if (!supabase) {
    return { success: false, message: "Database connection is not configured." };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, message: "Please sign in to submit a request." };
  }

  const payloadResult = parseCertificateEntriesFromFormData(
    serviceType,
    formData
  );
  if (!payloadResult.success) {
    return { success: false, message: payloadResult.message };
  }

  const file = formData.get("document");
  if (!(file instanceof File)) {
    return {
      success: false,
      message: "Please attach a valid government ID (JPG, PNG, or PDF).",
    };
  }

  const fileError = validateDocumentFile(file);
  if (fileError) {
    return { success: false, message: fileError };
  }

  const serviceLabel = formatServiceTypeLabel(serviceType);

  // Enforce live parish intake toggle from service_settings
  const { data: serviceSetting } = await supabase
    .from("service_settings")
    .select("is_accepting_requests")
    .eq("service_type", serviceType)
    .maybeSingle();

  if (serviceSetting && !serviceSetting.is_accepting_requests) {
    return {
      success: false,
      message: `Online requests for ${serviceLabel} are currently paused by the parish office.`,
    };
  }

  // 1. Insert service_request (DB partial unique index enforces max 1 active per type)
  const { data: insertedRequest, error: insertError } = await supabase
    .from("service_requests")
    .insert({
      user_id: user.id,
      service_type: serviceType,
      status: "pending",
      form_payload: payloadResult.payload,
    })
    .select("id, reference_no")
    .single();

  if (insertError || !insertedRequest) {
    const isDuplicateActive =
      insertError?.message?.includes("service_requests_one_active_per_type_idx") ??
      false;

    if (isDuplicateActive) {
      return {
        success: false,
        message: `You already have an active ${serviceLabel} request. Please wait for it to complete or cancel it while Pending.`,
      };
    }

    return {
      success: false,
      message:
        insertError?.message ?? `Could not create your ${serviceLabel} request.`,
    };
  }

  // 2. Upload government ID to private Supabase Storage bucket
  const safeName = sanitizeFileName(file.name || "valid-id");
  const storagePath = `${user.id}/${insertedRequest.id}/${Date.now()}-${safeName}`;
  const fileBuffer = await file.arrayBuffer();

  const { error: uploadError } = await supabase.storage
    .from("request-documents")
    .upload(storagePath, fileBuffer, {
      contentType: file.type,
      upsert: false,
    });

  if (uploadError) {
    // Roll back pending request if file upload failed
    await supabase
      .from("service_requests")
      .update({ status: "cancelled" })
      .eq("id", insertedRequest.id);

    return {
      success: false,
      message: `Document upload failed: ${uploadError.message}`,
    };
  }

  // 3. Record document metadata in request_documents
  const { error: docError } = await supabase.from("request_documents").insert({
    request_id: insertedRequest.id,
    storage_path: storagePath,
    label: "Valid Government ID",
    file_name: file.name,
    mime_type: file.type,
    size_bytes: file.size,
  });

  if (docError) {
    return {
      success: false,
      message: `Request created (${insertedRequest.reference_no}), but document metadata failed: ${docError.message}`,
    };
  }

  if (user.email) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("full_name")
      .eq("id", user.id)
      .maybeSingle();

    await notifyRequestSubmitted({
      to: user.email,
      fullName: profile?.full_name ?? "Parishioner",
      referenceNo: insertedRequest.reference_no,
      serviceLabel,
    });
  }

  revalidatePath("/home");
  revalidatePath("/services");
  revalidatePath("/ticket");
  revalidatePath("/staff");
  revalidatePath("/staff/requests");

  return {
    success: true,
    requestId: insertedRequest.id,
    message:
      payloadResult.entryCount > 1
        ? `${serviceLabel} batch (${payloadResult.entryCount} entries) ${insertedRequest.reference_no} submitted! Parish staff will review your documents shortly.`
        : `${serviceLabel} request ${insertedRequest.reference_no} submitted! Parish staff will review your documents shortly.`,
  };
}

export async function submitBaptismalRequestAction(
  formData: FormData
): Promise<ActionResult> {
  return submitCertificateRequestAction("baptismal_cert", formData);
}

export async function submitMassIntentionAction(
  rawInput: MassIntentionBatchInput | MassIntentionInput
): Promise<ActionResult> {
  const supabase = await createClient();
  if (!supabase) {
    return { success: false, message: "Database connection is not configured." };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, message: "Please sign in to submit a request." };
  }

  const normalizedInput =
    rawInput && typeof rawInput === "object" && "items" in rawInput
      ? rawInput
      : { items: [rawInput] };

  const parsed = massIntentionBatchSchema.safeParse(normalizedInput);
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Please check your form details.",
    };
  }

  const items = parsed.data.items;
  const validated = await validateAndPrepareMassIntentionItems(
    supabase,
    items,
    true
  );
  if (!validated.ok) {
    return { success: false, message: validated.message };
  }

  const firstItem = items[0];
  const enrichedItems = validated.enrichedItems;

  const { data: insertedRequest, error: insertError } = await supabase
    .from("service_requests")
    .insert({
      user_id: user.id,
      service_type: "mass_intention",
      status: "pending",
      mass_schedule_id: firstItem.massScheduleId,
      mass_date: firstItem.massDate,
      form_payload: {
        intention_type: firstItem.intentionType,
        intention_names: firstItem.intentionNames,
        additional_notes: firstItem.additionalNotes ?? "",
        item_count: enrichedItems.length,
        items: enrichedItems,
      },
    })
    .select("id, reference_no")
    .single();

  if (insertError || !insertedRequest) {
    const isDuplicateActive =
      insertError?.message?.includes("service_requests_one_active_per_type_idx") ??
      false;

    if (isDuplicateActive) {
      return {
        success: false,
        message:
          "You already have an active Mass Intention request. Please wait for it to complete or cancel it while Pending.",
      };
    }

    return {
      success: false,
      message:
        insertError?.message ?? "Could not submit your Mass Intention request.",
    };
  }

  // Insert normalized per-intention schedule entries so DB triggers enforce
  // capacity for every individual (mass_schedule_id, mass_date) slot.
  const { error: itemsInsertError } = await supabase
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
    await supabase
      .from("service_requests")
      .update({ status: "cancelled" })
      .eq("id", insertedRequest.id);

    return {
      success: false,
      message:
        itemsInsertError.message ??
        "Could not schedule all Mass intention entries. Please verify slot availability.",
    };
  }

  if (user.email) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("full_name")
      .eq("id", user.id)
      .maybeSingle();

    await notifyRequestSubmitted({
      to: user.email,
      fullName: profile?.full_name ?? "Parishioner",
      referenceNo: insertedRequest.reference_no,
      serviceLabel: formatServiceTypeLabel("mass_intention"),
    });
  }

  revalidatePath("/home");
  revalidatePath("/services");
  revalidatePath("/ticket");
  revalidatePath("/staff");
  revalidatePath("/staff/requests");

  return {
    success: true,
    requestId: insertedRequest.id,
    message:
      items.length > 1
        ? `Mass Intention batch (${items.length} intentions) ${insertedRequest.reference_no} submitted!`
        : `Mass Intention ${insertedRequest.reference_no} submitted!`,
  };
}

export async function cancelPendingRequestAction(
  requestId: string
): Promise<ActionResult> {
  const supabase = await createClient();
  if (!supabase) {
    return { success: false, message: "Database connection is not configured." };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, message: "Please sign in first." };
  }

  const { error } = await supabase
    .from("service_requests")
    .update({ status: "cancelled" })
    .eq("id", requestId)
    .eq("user_id", user.id)
    .eq("status", "pending");

  if (error) {
    return {
      success: false,
      message:
        error.message ||
        "Only Pending requests can be cancelled online. Once staff review begins, please contact the parish office.",
    };
  }

  revalidatePath("/home");
  revalidatePath("/services");
  revalidatePath("/ticket");

  return {
    success: true,
    message: "Your pending request has been cancelled.",
  };
}

export async function resubmitReturnedDocumentAction(
  formData: FormData
): Promise<ActionResult> {
  const supabase = await createClient();
  if (!supabase) {
    return { success: false, message: "Database connection is not configured." };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, message: "Please sign in first." };
  }

  const requestId = formData.get("requestId");
  const file = formData.get("document");

  if (
    typeof requestId !== "string" ||
    !z.string().uuid().safeParse(requestId).success
  ) {
    return { success: false, message: "Invalid request reference." };
  }

  if (!(file instanceof File)) {
    return {
      success: false,
      message: "Please select a replacement file (JPG, PNG, or PDF).",
    };
  }

  const fileError = validateDocumentFile(file);
  if (fileError) {
    return { success: false, message: fileError };
  }

  const { data: existingRequest } = await supabase
    .from("service_requests")
    .select("id, status, service_type")
    .eq("id", requestId)
    .eq("user_id", user.id)
    .is("archived_at", null)
    .maybeSingle();

  if (!existingRequest) {
    return {
      success: false,
      message: "We couldn't find that service request under your account.",
    };
  }

  if (existingRequest.service_type === "mass_intention") {
    return {
      success: false,
      message:
        "Mass Intention requests do not require document uploads. Please edit and resubmit your intention details instead.",
    };
  }

  if (existingRequest.status !== "returned") {
    return {
      success: false,
      message:
        "Replacement documents can only be uploaded when a request is Returned for Action.",
    };
  }

  const safeName = sanitizeFileName(file.name || "replacement-doc");
  const storagePath = `${user.id}/${requestId}/${Date.now()}-${safeName}`;
  const fileBuffer = await file.arrayBuffer();

  const { error: uploadError } = await supabase.storage
    .from("request-documents")
    .upload(storagePath, fileBuffer, {
      contentType: file.type,
      upsert: false,
    });

  if (uploadError) {
    return {
      success: false,
      message: `Upload failed: ${uploadError.message}`,
    };
  }

  const { error: docError } = await supabase.from("request_documents").insert({
    request_id: requestId,
    storage_path: storagePath,
    label: "Re-uploaded Requirement Document",
    file_name: file.name,
    mime_type: file.type,
    size_bytes: file.size,
  });

  if (docError) {
    return {
      success: false,
      message: `Could not save document record: ${docError.message}`,
    };
  }

  const { error: updateError } = await supabase
    .from("service_requests")
    .update({ status: "under_review" })
    .eq("id", requestId)
    .eq("user_id", user.id)
    .is("archived_at", null)
    .eq("status", "returned");

  if (updateError) {
    return {
      success: false,
      message: `Document uploaded, but could not resubmit request: ${updateError.message}`,
    };
  }

  revalidatePath("/home");
  revalidatePath("/ticket");
  revalidatePath("/staff");
  revalidatePath("/staff/requests");
  revalidatePath(`/staff/requests/${requestId}`);

  return {
    success: true,
    message:
      "Document re-uploaded! Your request is back Under Review with parish staff.",
  };
}

export async function resubmitReturnedCertificateAction(
  formData: FormData
): Promise<ActionResult> {
  const supabase = await createClient();
  if (!supabase) {
    return { success: false, message: "Database connection is not configured." };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, message: "Please sign in first." };
  }

  const requestId = formData.get("requestId");
  if (
    typeof requestId !== "string" ||
    !z.string().uuid().safeParse(requestId).success
  ) {
    return { success: false, message: "Invalid request reference." };
  }

  const { data: existingRequest } = await supabase
    .from("service_requests")
    .select("id, reference_no, service_type, status")
    .eq("id", requestId)
    .eq("user_id", user.id)
    .is("archived_at", null)
    .maybeSingle();

  if (!existingRequest) {
    return {
      success: false,
      message: "We couldn't find that service request under your account.",
    };
  }

  if (!CERTIFICATE_SERVICE_TYPE_SET.has(existingRequest.service_type)) {
    return {
      success: false,
      message: "Only certificate requests can be edited with this form.",
    };
  }

  if (existingRequest.status !== "returned") {
    return {
      success: false,
      message:
        "Certificate details can only be updated while the request is Returned for Action.",
    };
  }

  const certificateServiceType =
    existingRequest.service_type as CertificateServiceType;
  const payloadResult = parseCertificateEntriesFromFormData(
    certificateServiceType,
    formData
  );
  if (!payloadResult.success) {
    return { success: false, message: payloadResult.message };
  }

  const maybeFile = formData.get("document");
  const hasNewDocument = maybeFile instanceof File && maybeFile.size > 0;

  if (hasNewDocument) {
    const fileError = validateDocumentFile(maybeFile);
    if (fileError) {
      return { success: false, message: fileError };
    }

    const safeName = sanitizeFileName(maybeFile.name || "replacement-doc");
    const storagePath = `${user.id}/${requestId}/${Date.now()}-${safeName}`;
    const fileBuffer = await maybeFile.arrayBuffer();

    const { error: uploadError } = await supabase.storage
      .from("request-documents")
      .upload(storagePath, fileBuffer, {
        contentType: maybeFile.type,
        upsert: false,
      });

    if (uploadError) {
      return {
        success: false,
        message: `Document upload failed: ${uploadError.message}`,
      };
    }

    const { error: docError } = await supabase.from("request_documents").insert({
      request_id: requestId,
      storage_path: storagePath,
      label: "Re-uploaded Requirement Document",
      file_name: maybeFile.name,
      mime_type: maybeFile.type,
      size_bytes: maybeFile.size,
    });

    if (docError) {
      return {
        success: false,
        message: `Could not save replacement document record: ${docError.message}`,
      };
    }
  }

  const { error: updateError } = await supabase
    .from("service_requests")
    .update({
      form_payload: payloadResult.payload,
      status: "under_review",
    })
    .eq("id", requestId)
    .eq("user_id", user.id)
    .is("archived_at", null)
    .eq("status", "returned");

  if (updateError) {
    return {
      success: false,
      message: `Could not resubmit certificate request: ${updateError.message}`,
    };
  }

  try {
    const adminClient = createAdminClient();
    if (adminClient) {
      await adminClient.from("audit_logs").insert({
        actor_id: user.id,
        action: "certificate_resubmitted",
        entity: "service_requests",
        entity_id: requestId,
        old_status: "returned",
        new_status: "under_review",
        metadata: {
          entry_count: payloadResult.entryCount,
          document_reuploaded: hasNewDocument,
        },
      });
    }
  } catch {
    // Non-fatal: status trigger already logs returned -> under_review
  }

  revalidatePath("/home");
  revalidatePath("/ticket");
  revalidatePath("/staff");
  revalidatePath("/staff/requests");
  revalidatePath(`/staff/requests/${requestId}`);
  revalidatePath("/staff/audit-logs");

  return {
    success: true,
    requestId,
    message: hasNewDocument
      ? "Corrections and replacement document submitted! Your request is back Under Review."
      : "Updated certificate details submitted! Your request is back Under Review.",
  };
}

export async function resubmitReturnedMassIntentionAction(rawInput: {
  requestId: string;
  items: MassIntentionItemInput[];
}): Promise<ActionResult> {
  const supabase = await createClient();
  if (!supabase) {
    return { success: false, message: "Database connection is not configured." };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, message: "Please sign in first." };
  }

  const parsedId = z
    .string()
    .uuid("Invalid request reference.")
    .safeParse(rawInput?.requestId);
  if (!parsedId.success) {
    return { success: false, message: "Invalid request reference." };
  }
  const requestId = parsedId.data;

  const parsedBatch = massIntentionBatchSchema.safeParse({
    items: rawInput?.items,
  });
  if (!parsedBatch.success) {
    return {
      success: false,
      message:
        parsedBatch.error.issues[0]?.message ?? "Please check your form details.",
    };
  }

  const { data: existingRequest } = await supabase
    .from("service_requests")
    .select("id, reference_no, service_type, status, archived_at")
    .eq("id", requestId)
    .eq("user_id", user.id)
    .is("archived_at", null)
    .maybeSingle();

  if (!existingRequest) {
    return {
      success: false,
      message: "We couldn't find that service request under your account.",
    };
  }

  if (existingRequest.service_type !== "mass_intention") {
    return {
      success: false,
      message: "Only Mass Intention requests can be edited here.",
    };
  }

  if (existingRequest.status !== "returned") {
    return {
      success: false,
      message:
        "Mass Intention details can only be updated while the request is Returned for Action.",
    };
  }

  const items = parsedBatch.data.items;
  const validated = await validateAndPrepareMassIntentionItems(
    supabase,
    items,
    false
  );
  if (!validated.ok) {
    return { success: false, message: validated.message };
  }

  const { data: existingActiveItems } = await supabase
    .from("mass_intention_items")
    .select("id")
    .eq("request_id", requestId)
    .is("archived_at", null);

  const oldItemIds = (existingActiveItems ?? []).map((row) => row.id);
  const nowIso = new Date().toISOString();

  // Archive existing active child rows before inserting revised ones so
  // per-slot capacity triggers reflect the updated schedule cleanly.
  if (oldItemIds.length > 0) {
    const { error: archiveErr } = await supabase
      .from("mass_intention_items")
      .update({ archived_at: nowIso })
      .in("id", oldItemIds);

    if (archiveErr) {
      return {
        success: false,
        message: `Could not prepare updated Mass intention entries: ${archiveErr.message}`,
      };
    }
  }

  const { data: insertedItems, error: insertItemsErr } = await supabase
    .from("mass_intention_items")
    .insert(
      items.map((item, idx) => ({
        request_id: requestId,
        sort_index: idx,
        intention_type: item.intentionType,
        intention_names: item.intentionNames,
        mass_date: item.massDate,
        mass_schedule_id: item.massScheduleId,
        additional_notes: item.additionalNotes ?? "",
      }))
    )
    .select("id");

  if (insertItemsErr) {
    if (oldItemIds.length > 0) {
      await supabase
        .from("mass_intention_items")
        .update({ archived_at: null })
        .in("id", oldItemIds);
    }

    return {
      success: false,
      message:
        insertItemsErr.message ??
        "Could not schedule all revised Mass intention entries. Please verify slot availability.",
    };
  }

  const firstItem = items[0];
  const enrichedItems = validated.enrichedItems;

  const { error: updateErr } = await supabase
    .from("service_requests")
    .update({
      mass_schedule_id: firstItem.massScheduleId,
      mass_date: firstItem.massDate,
      form_payload: {
        intention_type: firstItem.intentionType,
        intention_names: firstItem.intentionNames,
        additional_notes: firstItem.additionalNotes ?? "",
        item_count: enrichedItems.length,
        items: enrichedItems,
      },
      status: "under_review",
    })
    .eq("id", requestId)
    .eq("user_id", user.id)
    .is("archived_at", null)
    .eq("status", "returned");

  if (updateErr) {
    const newItemIds = (insertedItems ?? []).map((row) => row.id);
    if (newItemIds.length > 0) {
      await supabase
        .from("mass_intention_items")
        .update({ archived_at: new Date().toISOString() })
        .in("id", newItemIds);
    }
    if (oldItemIds.length > 0) {
      await supabase
        .from("mass_intention_items")
        .update({ archived_at: null })
        .in("id", oldItemIds);
    }

    return {
      success: false,
      message: `Could not resubmit Mass Intention request: ${updateErr.message}`,
    };
  }

  revalidatePath("/home");
  revalidatePath("/services");
  revalidatePath("/ticket");
  revalidatePath("/staff");
  revalidatePath("/staff/requests");
  revalidatePath(`/staff/requests/${requestId}`);

  return {
    success: true,
    requestId,
    message:
      items.length > 1
        ? `Mass Intention batch (${items.length} intentions) updated and resubmitted! Your request is back Under Review.`
        : "Mass Intention details updated and resubmitted! Your request is back Under Review.",
  };
}

export async function updateProfileAction(
  rawInput: ProfileUpdateInput
): Promise<ActionResult> {
  const supabase = await createClient();
  if (!supabase) {
    return { success: false, message: "Database connection is not configured." };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { success: false, message: "Please sign in first." };
  }

  const parsed = profileUpdateSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Invalid profile details.",
    };
  }

  const { error } = await supabase
    .from("profiles")
    .update({
      full_name: parsed.data.fullName,
      contact_number: parsed.data.contactNumber || null,
    })
    .eq("id", user.id);

  if (error) {
    return {
      success: false,
      message: `Could not update profile: ${error.message}`,
    };
  }

  revalidatePath("/home");
  revalidatePath("/profile");

  return {
    success: true,
    message: "Your profile has been updated.",
  };
}

export async function requestMpinChangeOtpAction(): Promise<ActionResult> {
  const supabase = await createClient();
  if (!supabase) {
    return { success: false, message: "Database connection is not configured." };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || !user.email) {
    return { success: false, message: "Please sign in first." };
  }

  const { error } = await supabase.auth.signInWithOtp({
    email: user.email,
    options: {
      shouldCreateUser: false,
    },
  });

  if (error) {
    return {
      success: false,
      message: error.message || "Could not send verification code.",
    };
  }

  return {
    success: true,
    message: `We sent an 8-digit verification code to ${user.email}. Enter it below along with your new 4-digit MPIN.`,
  };
}

export async function confirmMpinChangeAction(
  rawInput: ChangeMpinInput
): Promise<ActionResult> {
  const supabase = await createClient();
  if (!supabase) {
    return { success: false, message: "Database connection is not configured." };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || !user.email) {
    return { success: false, message: "Please sign in first." };
  }

  const parsed = changeMpinSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      message:
        parsed.error.issues[0]?.message ?? "Please check your verification details.",
    };
  }

  const { error: otpError } = await supabase.auth.verifyOtp({
    email: user.email,
    token: parsed.data.otpCode.trim(),
    type: "email",
  });

  if (otpError) {
    return {
      success: false,
      message:
        otpError.message ||
        "Invalid or expired verification code. Please request a new code.",
    };
  }

  const adminClient = createAdminClient();
  const canUsePepper = isMpinPepperConfigured() && Boolean(adminClient);
  const derivedPassword = canUsePepper
    ? deriveSupabasePasswordFromMpin(user.email, parsed.data.newMpin)
    : deriveLegacySupabasePasswordFromMpin(user.email, parsed.data.newMpin);

  const { error: updateError } = await supabase.auth.updateUser({
    password: derivedPassword,
  });

  if (updateError) {
    return {
      success: false,
      message: updateError.message || "Could not update your 4-digit MPIN.",
    };
  }

  if (adminClient) {
    await adminClient
      .from("profiles")
      .update({ mpin_peppered: canUsePepper })
      .eq("id", user.id);
  }

  // Clear any previous lockout count for this email
  await recordLoginAttempt(user.email, true);

  const currentSessionId = await getCurrentVerifiedSessionId(supabase);
  await recordOrTouchUserSession({
    supabase,
    userId: user.id,
    sessionId: currentSessionId,
    forceTouch: true,
  });
  if (typeof supabase.auth.signOut === "function") {
    try {
      await supabase.auth.signOut({ scope: "others" });
    } catch {
      // Non-fatal: MPIN update succeeded
    }
  }
  await markOtherSessionsRevoked({
    supabase,
    userId: user.id,
    keepSessionId: currentSessionId,
    reason: "mpin_reset",
  });

  revalidatePath("/profile");

  return {
    success: true,
    message: "Your 4-digit MPIN has been updated successfully.",
  };
}

