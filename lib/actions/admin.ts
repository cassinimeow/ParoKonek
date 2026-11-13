"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { deriveSupabasePasswordFromMpin } from "@/lib/utils/mpin";
import {
  announcementInputSchema,
  announcementUpdateSchema,
  closedDateInputSchema,
  closedDateUpdateSchema,
  createStaffAccountSchema,
  massScheduleInputSchema,
  massScheduleUpdateSchema,
  normalizeTimeWithSeconds,
  officeHoursBatchSchema,
  serviceSettingInputSchema,
  updateUserRoleSchema,
  type AnnouncementInput,
  type AnnouncementUpdateInput,
  type ClosedDateInput,
  type ClosedDateUpdateInput,
  type CreateStaffAccountInput,
  type MassScheduleInput,
  type MassScheduleUpdateInput,
  type OfficeHourDayInput,
  type ServiceSettingInput,
  type UpdateUserRoleInput,
} from "@/lib/validations/admin";
import type { Json, UserRole } from "@/types/database";

export interface AdminActionResult {
  success: boolean;
  message: string;
}

const idBooleanSchema = z.object({
  id: z.string().uuid("Invalid record identifier."),
  value: z.boolean(),
});

const idOnlySchema = z.object({
  id: z.string().uuid("Invalid record identifier."),
});

async function requireActor(allowedRoles: readonly UserRole[]): Promise<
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

  if (error || !profile || !allowedRoles.includes(profile.role)) {
    return {
      ok: false,
      message: allowedRoles.includes("staff")
        ? "Unauthorized: Parish staff or administrator access required."
        : "Unauthorized: Parish administrator access required.",
    };
  }

  return { ok: true, supabase, userId: user.id, role: profile.role };
}

async function tryWriteAdminAuditLog(params: {
  actorId: string;
  action: string;
  entity: string;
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
      entity: params.entity,
      entity_id: params.entityId,
      old_status: params.oldStatus ?? null,
      new_status: params.newStatus ?? null,
      metadata: params.metadata ?? {},
    });
  } catch (err) {
    console.warn("Audit log write skipped:", err);
  }
}

function revalidatePhase6Paths(): void {
  revalidatePath("/");
  revalidatePath("/announcements");
  revalidatePath("/schedules");
  revalidatePath("/services");
  revalidatePath("/services/baptismal");
  revalidatePath("/services/mass-intention");
  revalidatePath("/staff");
  revalidatePath("/staff/announcements");
  revalidatePath("/staff/schedules");
  revalidatePath("/staff/users");
  revalidatePath("/staff/reports");
  revalidatePath("/staff/audit-logs");
}

// ============================================================================
// ANNOUNCEMENTS (Staff + Admin)
// ============================================================================

export async function createAnnouncementAction(
  rawInput: AnnouncementInput
): Promise<AdminActionResult> {
  const actor = await requireActor(["staff", "admin"]);
  if (!actor.ok) return { success: false, message: actor.message };

  const parsed = announcementInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      message:
        parsed.error.issues[0]?.message ?? "Please review announcement details.",
    };
  }

  const nowIso = new Date().toISOString();
  const { data: created, error } = await actor.supabase
    .from("announcements")
    .insert({
      title: parsed.data.title,
      body: parsed.data.body,
      posted_by: actor.userId,
      is_published: parsed.data.publishNow,
      published_at: parsed.data.publishNow ? nowIso : null,
    })
    .select("id")
    .single();

  if (error || !created) {
    return {
      success: false,
      message: error?.message ?? "Could not create announcement.",
    };
  }

  await tryWriteAdminAuditLog({
    actorId: actor.userId,
    action: parsed.data.publishNow
      ? "announcement_published"
      : "announcement_drafted",
    entity: "announcements",
    entityId: created.id,
    newStatus: parsed.data.publishNow ? "published" : "draft",
    metadata: { title: parsed.data.title },
  });

  revalidatePhase6Paths();
  return {
    success: true,
    message: parsed.data.publishNow
      ? "Announcement published to the parish feed."
      : "Announcement saved as draft.",
  };
}

export async function updateAnnouncementAction(
  rawInput: AnnouncementUpdateInput
): Promise<AdminActionResult> {
  const actor = await requireActor(["staff", "admin"]);
  if (!actor.ok) return { success: false, message: actor.message };

  const parsed = announcementUpdateSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      message:
        parsed.error.issues[0]?.message ?? "Please review announcement details.",
    };
  }

  const { error } = await actor.supabase
    .from("announcements")
    .update({
      title: parsed.data.title,
      body: parsed.data.body,
    })
    .eq("id", parsed.data.id);

  if (error) {
    return {
      success: false,
      message: error.message || "Could not update announcement.",
    };
  }

  await tryWriteAdminAuditLog({
    actorId: actor.userId,
    action: "announcement_updated",
    entity: "announcements",
    entityId: parsed.data.id,
    metadata: { title: parsed.data.title },
  });

  revalidatePhase6Paths();
  return { success: true, message: "Announcement updated." };
}

export async function toggleAnnouncementPublishAction(rawInput: {
  id: string;
  isPublished: boolean;
}): Promise<AdminActionResult> {
  const actor = await requireActor(["staff", "admin"]);
  if (!actor.ok) return { success: false, message: actor.message };

  const parsed = idBooleanSchema.safeParse({
    id: rawInput.id,
    value: rawInput.isPublished,
  });
  if (!parsed.success) {
    return { success: false, message: "Invalid announcement identifier." };
  }

  const { data: existing, error: fetchError } = await actor.supabase
    .from("announcements")
    .select("id, archived_at, published_at")
    .eq("id", parsed.data.id)
    .single();

  if (fetchError || !existing) {
    return { success: false, message: "Announcement not found." };
  }

  if (existing.archived_at && parsed.data.value) {
    return {
      success: false,
      message: "Restore an archived announcement before publishing it.",
    };
  }

  const nowIso = new Date().toISOString();
  const { error } = await actor.supabase
    .from("announcements")
    .update({
      is_published: parsed.data.value,
      published_at: parsed.data.value
        ? existing.published_at ?? nowIso
        : existing.published_at,
    })
    .eq("id", parsed.data.id);

  if (error) {
    return {
      success: false,
      message: error.message || "Could not update publish status.",
    };
  }

  await tryWriteAdminAuditLog({
    actorId: actor.userId,
    action: parsed.data.value
      ? "announcement_published"
      : "announcement_unpublished",
    entity: "announcements",
    entityId: parsed.data.id,
    newStatus: parsed.data.value ? "published" : "draft",
  });

  revalidatePhase6Paths();
  return {
    success: true,
    message: parsed.data.value
      ? "Announcement is now live on the parish website."
      : "Announcement unpublished and moved to drafts.",
  };
}

export async function archiveAnnouncementAction(rawInput: {
  id: string;
  restore: boolean;
}): Promise<AdminActionResult> {
  const actor = await requireActor(["staff", "admin"]);
  if (!actor.ok) return { success: false, message: actor.message };

  const parsed = idBooleanSchema.safeParse({
    id: rawInput.id,
    value: rawInput.restore,
  });
  if (!parsed.success) {
    return { success: false, message: "Invalid announcement identifier." };
  }

  const isRestoring = parsed.data.value;
  const nowIso = new Date().toISOString();

  const { error } = await actor.supabase
    .from("announcements")
    .update(
      isRestoring
        ? { archived_at: null }
        : { archived_at: nowIso, is_published: false }
    )
    .eq("id", parsed.data.id);

  if (error) {
    return {
      success: false,
      message: error.message || "Could not update archive status.",
    };
  }

  await tryWriteAdminAuditLog({
    actorId: actor.userId,
    action: isRestoring ? "announcement_restored" : "announcement_archived",
    entity: "announcements",
    entityId: parsed.data.id,
    newStatus: isRestoring ? "draft" : "archived",
  });

  revalidatePhase6Paths();
  return {
    success: true,
    message: isRestoring
      ? "Announcement restored to drafts."
      : "Announcement archived.",
  };
}

// ============================================================================
// MASS SCHEDULES (Admin only)
// ============================================================================

export async function createMassScheduleAction(
  rawInput: MassScheduleInput
): Promise<AdminActionResult> {
  const actor = await requireActor(["admin"]);
  if (!actor.ok) return { success: false, message: actor.message };

  const parsed = massScheduleInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      message:
        parsed.error.issues[0]?.message ?? "Please check mass schedule inputs.",
    };
  }

  const normalizedTime = normalizeTimeWithSeconds(parsed.data.massTime);
  const { data: created, error } = await actor.supabase
    .from("mass_schedules")
    .insert({
      day_of_week: parsed.data.dayOfWeek,
      mass_time: normalizedTime,
      label: parsed.data.label,
      language: parsed.data.language,
      intention_capacity: parsed.data.intentionCapacity,
      is_active: parsed.data.isActive,
    })
    .select("id")
    .single();

  if (error || !created) {
    const duplicate = error?.code === "23505";
    return {
      success: false,
      message: duplicate
        ? "A mass schedule with this day, time, and label already exists."
        : error?.message ?? "Could not add mass schedule.",
    };
  }

  await tryWriteAdminAuditLog({
    actorId: actor.userId,
    action: "mass_schedule_created",
    entity: "mass_schedules",
    entityId: created.id,
    newStatus: parsed.data.isActive ? "active" : "inactive",
    metadata: {
      day_of_week: parsed.data.dayOfWeek,
      mass_time: normalizedTime,
      label: parsed.data.label,
    },
  });

  revalidatePhase6Paths();
  return { success: true, message: "Mass schedule added." };
}

export async function updateMassScheduleAction(
  rawInput: MassScheduleUpdateInput
): Promise<AdminActionResult> {
  const actor = await requireActor(["admin"]);
  if (!actor.ok) return { success: false, message: actor.message };

  const parsed = massScheduleUpdateSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      message:
        parsed.error.issues[0]?.message ?? "Please check mass schedule inputs.",
    };
  }

  const normalizedTime = normalizeTimeWithSeconds(parsed.data.massTime);
  const { error } = await actor.supabase
    .from("mass_schedules")
    .update({
      day_of_week: parsed.data.dayOfWeek,
      mass_time: normalizedTime,
      label: parsed.data.label,
      language: parsed.data.language,
      intention_capacity: parsed.data.intentionCapacity,
      is_active: parsed.data.isActive,
    })
    .eq("id", parsed.data.id);

  if (error) {
    const duplicate = error.code === "23505";
    return {
      success: false,
      message: duplicate
        ? "Another mass schedule already uses this day, time, and label."
        : error.message || "Could not update mass schedule.",
    };
  }

  await tryWriteAdminAuditLog({
    actorId: actor.userId,
    action: "mass_schedule_updated",
    entity: "mass_schedules",
    entityId: parsed.data.id,
    newStatus: parsed.data.isActive ? "active" : "inactive",
    metadata: {
      day_of_week: parsed.data.dayOfWeek,
      mass_time: normalizedTime,
      label: parsed.data.label,
    },
  });

  revalidatePhase6Paths();
  return { success: true, message: "Mass schedule updated." };
}

export async function toggleMassScheduleActiveAction(rawInput: {
  id: string;
  isActive: boolean;
}): Promise<AdminActionResult> {
  const actor = await requireActor(["admin"]);
  if (!actor.ok) return { success: false, message: actor.message };

  const parsed = idBooleanSchema.safeParse({
    id: rawInput.id,
    value: rawInput.isActive,
  });
  if (!parsed.success) {
    return { success: false, message: "Invalid mass schedule identifier." };
  }

  const { error } = await actor.supabase
    .from("mass_schedules")
    .update({ is_active: parsed.data.value })
    .eq("id", parsed.data.id);

  if (error) {
    return {
      success: false,
      message: error.message || "Could not toggle mass schedule status.",
    };
  }

  await tryWriteAdminAuditLog({
    actorId: actor.userId,
    action: parsed.data.value
      ? "mass_schedule_activated"
      : "mass_schedule_deactivated",
    entity: "mass_schedules",
    entityId: parsed.data.id,
    newStatus: parsed.data.value ? "active" : "inactive",
  });

  revalidatePhase6Paths();
  return {
    success: true,
    message: parsed.data.value
      ? "Mass schedule activated and visible to parishioners."
      : "Mass schedule paused.",
  };
}

// ============================================================================
// OFFICE HOURS (Admin only)
// ============================================================================

export async function saveOfficeHoursAction(rawInput: {
  days: OfficeHourDayInput[];
}): Promise<AdminActionResult> {
  const actor = await requireActor(["admin"]);
  if (!actor.ok) return { success: false, message: actor.message };

  const parsed = officeHoursBatchSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      message:
        parsed.error.issues[0]?.message ?? "Please verify all 7 days of hours.",
    };
  }

  const daySet = new Set(parsed.data.days.map((d) => d.dayOfWeek));
  if (daySet.size !== 7) {
    return {
      success: false,
      message: "Office hours must cover all 7 days (Sunday to Saturday).",
    };
  }

  const rowsToUpsert = parsed.data.days.map((d) => ({
    day_of_week: d.dayOfWeek,
    day_name: d.dayName,
    is_open: d.isOpen,
    open_time: normalizeTimeWithSeconds(d.openTime),
    close_time: normalizeTimeWithSeconds(d.closeTime),
    break_start:
      d.hasBreak && d.breakStart ? normalizeTimeWithSeconds(d.breakStart) : null,
    break_end:
      d.hasBreak && d.breakEnd ? normalizeTimeWithSeconds(d.breakEnd) : null,
  }));

  const { error } = await actor.supabase
    .from("office_hours")
    .upsert(rowsToUpsert, { onConflict: "day_of_week" });

  if (error) {
    return {
      success: false,
      message: error.message || "Could not save office hours.",
    };
  }

  await tryWriteAdminAuditLog({
    actorId: actor.userId,
    action: "office_hours_updated",
    entity: "office_hours",
    entityId: actor.userId,
    metadata: { days_updated: 7 },
  });

  revalidatePhase6Paths();
  return { success: true, message: "Parish office hours saved." };
}

// ============================================================================
// CLOSED DATES / HOLIDAYS (Admin only)
// ============================================================================

export async function addClosedDateAction(
  rawInput: ClosedDateInput
): Promise<AdminActionResult> {
  const actor = await requireActor(["admin"]);
  if (!actor.ok) return { success: false, message: actor.message };

  const parsed = closedDateInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Invalid closed date details.",
    };
  }

  const { data: created, error } = await actor.supabase
    .from("closed_dates")
    .insert({
      closed_date: parsed.data.closedDate,
      reason: parsed.data.reason,
      created_by: actor.userId,
    })
    .select("id")
    .single();

  if (error || !created) {
    const duplicate = error?.code === "23505";
    return {
      success: false,
      message: duplicate
        ? "That calendar date is already marked as closed."
        : error?.message ?? "Could not add closed date.",
    };
  }

  await tryWriteAdminAuditLog({
    actorId: actor.userId,
    action: "closed_date_added",
    entity: "closed_dates",
    entityId: created.id,
    metadata: {
      closed_date: parsed.data.closedDate,
      reason: parsed.data.reason,
    },
  });

  revalidatePhase6Paths();
  return { success: true, message: "Closed date added to parish calendar." };
}

export async function updateClosedDateAction(
  rawInput: ClosedDateUpdateInput
): Promise<AdminActionResult> {
  const actor = await requireActor(["admin"]);
  if (!actor.ok) return { success: false, message: actor.message };

  const parsed = closedDateUpdateSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Invalid closed date details.",
    };
  }

  const { error } = await actor.supabase
    .from("closed_dates")
    .update({
      closed_date: parsed.data.closedDate,
      reason: parsed.data.reason,
    })
    .eq("id", parsed.data.id);

  if (error) {
    const duplicate = error.code === "23505";
    return {
      success: false,
      message: duplicate
        ? "Another entry already exists for that calendar date."
        : error.message || "Could not update closed date.",
    };
  }

  revalidatePhase6Paths();
  return { success: true, message: "Closed date updated." };
}

export async function removeClosedDateAction(rawInput: {
  id: string;
}): Promise<AdminActionResult> {
  const actor = await requireActor(["admin"]);
  if (!actor.ok) return { success: false, message: actor.message };

  const parsed = idOnlySchema.safeParse(rawInput);
  if (!parsed.success) {
    return { success: false, message: "Invalid closed date identifier." };
  }

  const adminClient = createAdminClient();
  if (!adminClient) {
    return {
      success: false,
      message:
        "Removing closed dates requires SUPABASE_SERVICE_ROLE_KEY in .env.local. You can still edit the date or reason instead.",
    };
  }

  const { error } = await adminClient
    .from("closed_dates")
    .delete()
    .eq("id", parsed.data.id);

  if (error) {
    return {
      success: false,
      message: error.message || "Could not remove closed date.",
    };
  }

  await tryWriteAdminAuditLog({
    actorId: actor.userId,
    action: "closed_date_removed",
    entity: "closed_dates",
    entityId: parsed.data.id,
  });

  revalidatePhase6Paths();
  return { success: true, message: "Closed date removed." };
}

// ============================================================================
// SERVICE SETTINGS (Admin only)
// ============================================================================

export async function updateServiceSettingAction(
  rawInput: ServiceSettingInput
): Promise<AdminActionResult> {
  const actor = await requireActor(["admin"]);
  if (!actor.ok) return { success: false, message: actor.message };

  const parsed = serviceSettingInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      message:
        parsed.error.issues[0]?.message ?? "Please verify service setting inputs.",
    };
  }

  const { error } = await actor.supabase
    .from("service_settings")
    .update({
      display_name: parsed.data.displayName,
      min_lead_days: parsed.data.minLeadDays,
      processing_working_days: parsed.data.processingWorkingDays,
      ticket_validity_working_days: parsed.data.ticketValidityWorkingDays,
      default_capacity: parsed.data.defaultCapacity,
      is_accepting_requests: parsed.data.isAcceptingRequests,
    })
    .eq("service_type", parsed.data.serviceType);

  if (error) {
    return {
      success: false,
      message: error.message || "Could not update service settings.",
    };
  }

  await tryWriteAdminAuditLog({
    actorId: actor.userId,
    action: "service_setting_updated",
    entity: "service_settings",
    entityId: actor.userId,
    newStatus: parsed.data.isAcceptingRequests ? "accepting" : "paused",
    metadata: {
      service_type: parsed.data.serviceType,
      min_lead_days: parsed.data.minLeadDays,
      processing_working_days: parsed.data.processingWorkingDays,
      ticket_validity_working_days: parsed.data.ticketValidityWorkingDays,
      default_capacity: parsed.data.defaultCapacity,
    },
  });

  revalidatePhase6Paths();
  return {
    success: true,
    message: `${parsed.data.displayName} settings updated.`,
  };
}

// ============================================================================
// USER ROLES & STAFF ACCOUNTS (Admin only)
// ============================================================================

export async function updateUserRoleAction(
  rawInput: UpdateUserRoleInput
): Promise<AdminActionResult> {
  const actor = await requireActor(["admin"]);
  if (!actor.ok) return { success: false, message: actor.message };

  const parsed = updateUserRoleSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Invalid role update request.",
    };
  }

  if (parsed.data.userId === actor.userId && parsed.data.role !== "admin") {
    return {
      success: false,
      message:
        "You cannot remove your own Administrator role while signed in.",
    };
  }

  const { data: targetProfile, error: fetchError } = await actor.supabase
    .from("profiles")
    .select("id, full_name, role")
    .eq("id", parsed.data.userId)
    .single();

  if (fetchError || !targetProfile) {
    return { success: false, message: "User account not found." };
  }

  if (targetProfile.role === parsed.data.role) {
    return {
      success: true,
      message: `${targetProfile.full_name || "Account"} already has the ${parsed.data.role} role.`,
    };
  }

  if (targetProfile.role === "admin" && parsed.data.role !== "admin") {
    const { count: adminCount } = await actor.supabase
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("role", "admin");

    if ((adminCount ?? 0) <= 1) {
      return {
        success: false,
        message: "At least one Administrator account must remain active.",
      };
    }
  }

  const { error: updateError } = await actor.supabase
    .from("profiles")
    .update({ role: parsed.data.role })
    .eq("id", parsed.data.userId);

  if (updateError) {
    return {
      success: false,
      message: updateError.message || "Could not update account role.",
    };
  }

  await tryWriteAdminAuditLog({
    actorId: actor.userId,
    action: "user_role_changed",
    entity: "profiles",
    entityId: parsed.data.userId,
    oldStatus: targetProfile.role,
    newStatus: parsed.data.role,
  });

  revalidatePhase6Paths();
  return {
    success: true,
    message: `Updated ${targetProfile.full_name || "account"} role from ${targetProfile.role} to ${parsed.data.role}.`,
  };
}

export async function createStaffUserAction(
  rawInput: CreateStaffAccountInput
): Promise<AdminActionResult> {
  const actor = await requireActor(["admin"]);
  if (!actor.ok) return { success: false, message: actor.message };

  const parsed = createStaffAccountSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      message:
        parsed.error.issues[0]?.message ?? "Please verify account details.",
    };
  }

  const adminClient = createAdminClient();
  if (!adminClient) {
    return {
      success: false,
      message:
        "Direct account creation requires SUPABASE_SERVICE_ROLE_KEY in .env.local. Alternatively, have the person register via Sign Up and promote their role in the table below.",
    };
  }

  const emailNormalized = parsed.data.email.trim().toLowerCase();
  const password = deriveSupabasePasswordFromMpin(
    emailNormalized,
    parsed.data.mpin
  );

  const { data: createdAuth, error: createError } =
    await adminClient.auth.admin.createUser({
      email: emailNormalized,
      password,
      email_confirm: true,
      user_metadata: {
        full_name: parsed.data.fullName,
        contact_number: parsed.data.contactNumber || null,
      },
    });

  if (createError || !createdAuth.user) {
    return {
      success: false,
      message: createError?.message ?? "Could not create staff account.",
    };
  }

  const { error: profileError } = await adminClient
    .from("profiles")
    .update({
      full_name: parsed.data.fullName,
      contact_number: parsed.data.contactNumber || null,
      role: parsed.data.role,
    })
    .eq("id", createdAuth.user.id);

  if (profileError) {
    return {
      success: false,
      message: `Auth user created, but role update failed: ${profileError.message}`,
    };
  }

  await tryWriteAdminAuditLog({
    actorId: actor.userId,
    action: "staff_account_created",
    entity: "profiles",
    entityId: createdAuth.user.id,
    newStatus: parsed.data.role,
    metadata: { email: emailNormalized, full_name: parsed.data.fullName },
  });

  revalidatePhase6Paths();
  return {
    success: true,
    message: `Created ${parsed.data.role} account for ${parsed.data.fullName} (${emailNormalized}). They can sign in with their email and 4-digit MPIN.`,
  };
}
