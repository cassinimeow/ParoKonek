"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { recordLoginAttempt } from "@/lib/supabase/login-attempts";
import { createClient } from "@/lib/supabase/server";
import {
  baptismalRequestSchema,
  massIntentionSchema,
  profileUpdateSchema,
  changeMpinSchema,
  validateDocumentFile,
  type MassIntentionInput,
  type ProfileUpdateInput,
  type ChangeMpinInput,
} from "@/lib/validations/requests";
import { deriveSupabasePasswordFromMpin } from "@/lib/utils/mpin";
import { formatServiceTypeLabel } from "@/lib/utils/requests-display";
import {
  addCalendarDaysIso,
  formatReadableDate,
  getIsoDayOfWeek,
  getManilaTodayIso,
} from "@/lib/utils/scheduling";
import { notifyRequestSubmitted } from "@/lib/email/resend";

export interface ActionResult {
  success: boolean;
  message: string;
  requestId?: string;
}

function sanitizeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 80);
}

export async function submitBaptismalRequestAction(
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
    return { success: false, message: "Please sign in to submit a request." };
  }

  const parsed = baptismalRequestSchema.safeParse({
    baptizedFullName: formData.get("baptizedFullName"),
    approximateBaptismDate: formData.get("approximateBaptismDate"),
    fatherName: formData.get("fatherName"),
    motherName: formData.get("motherName"),
    purpose: formData.get("purpose"),
  });

  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Please check your form details.",
    };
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

  // Enforce live parish intake toggle from service_settings
  const { data: serviceSetting } = await supabase
    .from("service_settings")
    .select("is_accepting_requests")
    .eq("service_type", "baptismal_cert")
    .maybeSingle();

  if (serviceSetting && !serviceSetting.is_accepting_requests) {
    return {
      success: false,
      message:
        "Online requests for Baptismal Certificates are currently paused by the parish office.",
    };
  }

  // 1. Insert service_request (DB partial unique index enforces max 1 active per type)
  const { data: insertedRequest, error: insertError } = await supabase
    .from("service_requests")
    .insert({
      user_id: user.id,
      service_type: "baptismal_cert",
      status: "pending",
      form_payload: {
        baptized_full_name: parsed.data.baptizedFullName,
        approximate_baptism_date: parsed.data.approximateBaptismDate,
        father_name: parsed.data.fatherName,
        mother_name: parsed.data.motherName,
        purpose: parsed.data.purpose,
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
          "You already have an active Baptismal Certificate request. Please wait for it to complete or cancel it while Pending.",
      };
    }

    return {
      success: false,
      message:
        insertError?.message ??
        "Could not create your Baptismal Certificate request.",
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
      serviceLabel: formatServiceTypeLabel("baptismal_cert"),
    });
  }

  revalidatePath("/home");
  revalidatePath("/services");
  revalidatePath("/ticket");

  return {
    success: true,
    requestId: insertedRequest.id,
    message: `Baptismal Certificate request ${insertedRequest.reference_no} submitted! Parish staff will review your documents shortly.`,
  };
}

export async function submitMassIntentionAction(
  rawInput: MassIntentionInput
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

  const parsed = massIntentionSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Please check your form details.",
    };
  }

  // Enforce live parish intake toggle and lead-day / slot rules from service_settings
  const { data: serviceSetting } = await supabase
    .from("service_settings")
    .select("is_accepting_requests, min_lead_days")
    .eq("service_type", "mass_intention")
    .maybeSingle();

  if (serviceSetting && !serviceSetting.is_accepting_requests) {
    return {
      success: false,
      message:
        "Online submissions for Mass Intentions are currently paused by the parish office.",
    };
  }

  const leadDays = serviceSetting?.min_lead_days ?? 2;
  const earliestDateIso = addCalendarDaysIso(getManilaTodayIso(), leadDays);
  if (parsed.data.massDate < earliestDateIso) {
    return {
      success: false,
      message: `Mass Intention requests must be submitted at least ${leadDays} ${
        leadDays === 1 ? "day" : "days"
      } in advance (earliest available: ${formatReadableDate(earliestDateIso)}).`,
    };
  }

  const { data: scheduleSlot } = await supabase
    .from("mass_schedules")
    .select("id, day_of_week, is_active")
    .eq("id", parsed.data.massScheduleId)
    .maybeSingle();

  if (!scheduleSlot || !scheduleSlot.is_active) {
    return {
      success: false,
      message:
        "The selected Mass schedule is no longer active. Please pick another slot.",
    };
  }

  const requestedDow = getIsoDayOfWeek(parsed.data.massDate);
  if (requestedDow === null || scheduleSlot.day_of_week !== requestedDow) {
    return {
      success: false,
      message: "The selected Mass schedule does not match the chosen Mass date.",
    };
  }

  const { data: insertedRequest, error: insertError } = await supabase
    .from("service_requests")
    .insert({
      user_id: user.id,
      service_type: "mass_intention",
      status: "pending",
      mass_schedule_id: parsed.data.massScheduleId,
      mass_date: parsed.data.massDate,
      form_payload: {
        intention_type: parsed.data.intentionType,
        intention_names: parsed.data.intentionNames,
        additional_notes: parsed.data.additionalNotes ?? "",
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

  return {
    success: true,
    requestId: insertedRequest.id,
    message: `Mass Intention ${insertedRequest.reference_no} submitted!`,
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
    .select("id, status")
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

  return {
    success: true,
    message:
      "Document re-uploaded! Your request is back Under Review with parish staff.",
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

