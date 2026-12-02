"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { recordLoginAttempt } from "@/lib/supabase/login-attempts";
import { createClient } from "@/lib/supabase/server";
import {
  baptismalRequestSchema,
  confirmationRequestSchema,
  firstCommunionRequestSchema,
  goodMoralRequestSchema,
  massIntentionBatchSchema,
  noRecordRequestSchema,
  permissionRequestSchema,
  profileUpdateSchema,
  changeMpinSchema,
  validateDocumentFile,
  type MassIntentionBatchInput,
  type MassIntentionInput,
  type MassIntentionItemInput,
  type ProfileUpdateInput,
  type ChangeMpinInput,
} from "@/lib/validations/requests";
import { deriveSupabasePasswordFromMpin } from "@/lib/utils/mpin";
import {
  format24hTimeTo12h,
  formatServiceTypeLabel,
} from "@/lib/utils/requests-display";
import {
  addCalendarDaysIso,
  formatReadableDate,
  getIsoDayOfWeek,
  getManilaTodayIso,
} from "@/lib/utils/scheduling";
import { notifyRequestSubmitted } from "@/lib/email/resend";
import type { Json, ServiceType } from "@/types/database";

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

function readFormString(formData: FormData, key: string): string {
  const val = formData.get(key);
  return typeof val === "string" ? val : "";
}

function readFormOptionalString(
  formData: FormData,
  key: string
): string | undefined {
  const val = formData.get(key);
  return typeof val === "string" ? val : undefined;
}

function parseCertificatePayload(
  serviceType: CertificateServiceType,
  formData: FormData
): { success: true; payload: { [key: string]: Json } } | { success: false; message: string } {
  switch (serviceType) {
    case "baptismal_cert": {
      const parsed = baptismalRequestSchema.safeParse({
        baptizedFullName: readFormString(formData, "baptizedFullName"),
        approximateBaptismDate: readFormString(formData, "approximateBaptismDate"),
        fatherName: readFormString(formData, "fatherName"),
        motherName: readFormString(formData, "motherName"),
        purpose: readFormString(formData, "purpose"),
      });
      if (!parsed.success) {
        return {
          success: false,
          message: parsed.error.issues[0]?.message ?? "Please check your form details.",
        };
      }
      return {
        success: true,
        payload: {
          baptized_full_name: parsed.data.baptizedFullName,
          subject_full_name: parsed.data.baptizedFullName,
          approximate_baptism_date: parsed.data.approximateBaptismDate,
          father_name: parsed.data.fatherName,
          mother_name: parsed.data.motherName,
          purpose: parsed.data.purpose,
        },
      };
    }
    case "first_communion_cert": {
      const parsed = firstCommunionRequestSchema.safeParse({
        subjectFullName: readFormString(formData, "subjectFullName"),
        sacramentDate: readFormString(formData, "sacramentDate"),
        schoolOrProgram: readFormOptionalString(formData, "schoolOrProgram"),
        fatherName: readFormString(formData, "fatherName"),
        motherName: readFormString(formData, "motherName"),
        purpose: readFormString(formData, "purpose"),
      });
      if (!parsed.success) {
        return {
          success: false,
          message: parsed.error.issues[0]?.message ?? "Please check your form details.",
        };
      }
      return {
        success: true,
        payload: {
          subject_full_name: parsed.data.subjectFullName,
          sacrament_date: parsed.data.sacramentDate,
          school_or_program: parsed.data.schoolOrProgram ?? "",
          father_name: parsed.data.fatherName,
          mother_name: parsed.data.motherName,
          purpose: parsed.data.purpose,
        },
      };
    }
    case "confirmation_cert": {
      const parsed = confirmationRequestSchema.safeParse({
        subjectFullName: readFormString(formData, "subjectFullName"),
        sacramentDate: readFormString(formData, "sacramentDate"),
        sponsorNames: readFormOptionalString(formData, "sponsorNames"),
        fatherName: readFormString(formData, "fatherName"),
        motherName: readFormString(formData, "motherName"),
        purpose: readFormString(formData, "purpose"),
      });
      if (!parsed.success) {
        return {
          success: false,
          message: parsed.error.issues[0]?.message ?? "Please check your form details.",
        };
      }
      return {
        success: true,
        payload: {
          subject_full_name: parsed.data.subjectFullName,
          sacrament_date: parsed.data.sacramentDate,
          sponsor_names: parsed.data.sponsorNames ?? "",
          father_name: parsed.data.fatherName,
          mother_name: parsed.data.motherName,
          purpose: parsed.data.purpose,
        },
      };
    }
    case "good_moral_cert": {
      const parsed = goodMoralRequestSchema.safeParse({
        subjectFullName: readFormString(formData, "subjectFullName"),
        birthDate: readFormString(formData, "birthDate"),
        parishAddress: readFormString(formData, "parishAddress"),
        yearsInParish: readFormOptionalString(formData, "yearsInParish"),
        purpose: readFormString(formData, "purpose"),
      });
      if (!parsed.success) {
        return {
          success: false,
          message: parsed.error.issues[0]?.message ?? "Please check your form details.",
        };
      }
      return {
        success: true,
        payload: {
          subject_full_name: parsed.data.subjectFullName,
          birth_date: parsed.data.birthDate,
          parish_address: parsed.data.parishAddress,
          years_in_parish: parsed.data.yearsInParish ?? "",
          purpose: parsed.data.purpose,
        },
      };
    }
    case "permission_cert": {
      const parsed = permissionRequestSchema.safeParse({
        subjectFullName: readFormString(formData, "subjectFullName"),
        targetSacrament: readFormString(formData, "targetSacrament"),
        receivingParish: readFormString(formData, "receivingParish"),
        targetDate: readFormString(formData, "targetDate"),
        purpose: readFormString(formData, "purpose"),
      });
      if (!parsed.success) {
        return {
          success: false,
          message: parsed.error.issues[0]?.message ?? "Please check your form details.",
        };
      }
      return {
        success: true,
        payload: {
          subject_full_name: parsed.data.subjectFullName,
          target_sacrament: parsed.data.targetSacrament,
          receiving_parish: parsed.data.receivingParish,
          target_date: parsed.data.targetDate,
          purpose: parsed.data.purpose,
        },
      };
    }
    case "no_record_cert": {
      const parsed = noRecordRequestSchema.safeParse({
        subjectFullName: readFormString(formData, "subjectFullName"),
        recordScope: readFormString(formData, "recordScope"),
        birthDate: readFormString(formData, "birthDate"),
        fatherName: readFormString(formData, "fatherName"),
        motherName: readFormString(formData, "motherName"),
        purpose: readFormString(formData, "purpose"),
      });
      if (!parsed.success) {
        return {
          success: false,
          message: parsed.error.issues[0]?.message ?? "Please check your form details.",
        };
      }
      return {
        success: true,
        payload: {
          subject_full_name: parsed.data.subjectFullName,
          record_scope: parsed.data.recordScope,
          birth_date: parsed.data.birthDate,
          father_name: parsed.data.fatherName,
          mother_name: parsed.data.motherName,
          purpose: parsed.data.purpose,
        },
      };
    }
  }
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

  const payloadResult = parseCertificatePayload(serviceType, formData);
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
    message: `${serviceLabel} request ${insertedRequest.reference_no} submitted! Parish staff will review your documents shortly.`,
  };
}

export async function submitBaptismalRequestAction(
  formData: FormData
): Promise<ActionResult> {
  return submitCertificateRequestAction("baptismal_cert", formData);
}

async function validateAndPrepareMassIntentionItems(
  supabase: NonNullable<Awaited<ReturnType<typeof createClient>>>,
  items: MassIntentionItemInput[],
  enforceIntakeToggle: boolean
): Promise<
  | {
      ok: true;
      enrichedItems: Array<{
        sort_index: number;
        intention_type: string;
        intention_names: string;
        mass_date: string;
        mass_schedule_id: string;
        mass_schedule_label: string;
        additional_notes: string;
      }>;
    }
  | { ok: false; message: string }
> {
  const { data: serviceSetting } = await supabase
    .from("service_settings")
    .select("is_accepting_requests, min_lead_days")
    .eq("service_type", "mass_intention")
    .maybeSingle();

  if (enforceIntakeToggle && serviceSetting && !serviceSetting.is_accepting_requests) {
    return {
      ok: false,
      message:
        "Online submissions for Mass Intentions are currently paused by the parish office.",
    };
  }

  const leadDays = serviceSetting?.min_lead_days ?? 2;
  const earliestDateIso = addCalendarDaysIso(getManilaTodayIso(), leadDays);

  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    if (item.massDate < earliestDateIso) {
      const prefix = items.length > 1 ? `Intention #${i + 1}: ` : "";
      return {
        ok: false,
        message: `${prefix}Mass Intention requests must be submitted at least ${leadDays} ${
          leadDays === 1 ? "day" : "days"
        } in advance (earliest available: ${formatReadableDate(earliestDateIso)}).`,
      };
    }
  }

  const uniqueScheduleIds = Array.from(
    new Set(items.map((item) => item.massScheduleId))
  );
  const uniqueDates = Array.from(new Set(items.map((item) => item.massDate)));

  const [schedulesRes, closedDatesRes] = await Promise.all([
    supabase
      .from("mass_schedules")
      .select("id, day_of_week, is_active, mass_time, label")
      .in("id", uniqueScheduleIds),
    supabase
      .from("closed_dates")
      .select("closed_date, reason")
      .in("closed_date", uniqueDates),
  ]);

  const scheduleMap = new Map(
    (schedulesRes.data ?? []).map((slot) => [slot.id, slot])
  );
  const closedMap = new Map(
    (closedDatesRes.data ?? []).map((row) => [row.closed_date, row.reason])
  );

  for (let i = 0; i < items.length; i += 1) {
    const item = items[i];
    const prefix = items.length > 1 ? `Intention #${i + 1}: ` : "";

    const closedReason = closedMap.get(item.massDate);
    if (closedReason) {
      return {
        ok: false,
        message: `${prefix}${formatReadableDate(item.massDate)} is unavailable (${closedReason}). Please choose another Mass date.`,
      };
    }

    const scheduleSlot = scheduleMap.get(item.massScheduleId);
    if (!scheduleSlot || !scheduleSlot.is_active) {
      return {
        ok: false,
        message: `${prefix}The selected Mass schedule is no longer active. Please pick another slot.`,
      };
    }

    const requestedDow = getIsoDayOfWeek(item.massDate);
    if (requestedDow === null || scheduleSlot.day_of_week !== requestedDow) {
      return {
        ok: false,
        message: `${prefix}The selected Mass schedule does not match the chosen Mass date.`,
      };
    }
  }

  return {
    ok: true,
    enrichedItems: items.map((item, idx) => {
      const slot = scheduleMap.get(item.massScheduleId);
      return {
        sort_index: idx,
        intention_type: item.intentionType,
        intention_names: item.intentionNames,
        mass_date: item.massDate,
        mass_schedule_id: item.massScheduleId,
        mass_schedule_label: slot
          ? `${format24hTimeTo12h(slot.mass_time)} — ${slot.label}`
          : "",
        additional_notes: item.additionalNotes ?? "",
      };
    }),
  };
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

  const derivedPassword = deriveSupabasePasswordFromMpin(
    user.email,
    parsed.data.newMpin
  );

  const { error: updateError } = await supabase.auth.updateUser({
    password: derivedPassword,
  });

  if (updateError) {
    return {
      success: false,
      message: updateError.message || "Could not update your 4-digit MPIN.",
    };
  }

  // Clear any previous lockout count for this email
  await recordLoginAttempt(user.email, true);

  revalidatePath("/profile");

  return {
    success: true,
    message: "Your 4-digit MPIN has been updated successfully.",
  };
}

