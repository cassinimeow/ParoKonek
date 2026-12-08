"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import {
  deriveSupabasePasswordFromMpin,
  isMpinPepperConfigured,
} from "@/lib/utils/mpin";
import {
  ADMIN_ROLES,
  STAFF_AND_ADMIN_ROLES,
  isAdminRole,
  isSuperAdminRole,
} from "@/lib/utils/roles";
import {
  ANNOUNCEMENT_IMAGES_BUCKET,
  getAnnouncementImageExtension,
  hasValidImageMagicBytes,
  validateAnnouncementImageFile,
} from "@/lib/utils/announcements";
import {
  announcementInputSchema,
  announcementUpdateSchema,
  archiveMassScheduleSchema,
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
  type ArchiveMassScheduleInput,
  type ClosedDateInput,
  type ClosedDateUpdateInput,
  type CreateStaffAccountInput,
  type MassScheduleInput,
  type MassScheduleUpdateInput,
  type OfficeHourDayInput,
  type ServiceSettingInput,
  type UpdateUserRoleInput,
} from "@/lib/validations/admin";
import { format24hTimeTo12h } from "@/lib/utils/requests-display";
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
  revalidatePath("/home");
  revalidatePath("/announcements");
  revalidatePath("/schedules");
  revalidatePath("/services");
  revalidatePath("/services/baptismal");
  revalidatePath("/services/mass-intention");
  revalidatePath("/ticket");
  revalidatePath("/walk-in");
  revalidatePath("/staff");
  revalidatePath("/staff/announcements");
  revalidatePath("/staff/schedules");
  revalidatePath("/staff/users");
  revalidatePath("/staff/reports");
  revalidatePath("/staff/audit-logs");
}

async function uploadAnnouncementImageIfPresent(params: {
  supabase: NonNullable<Awaited<ReturnType<typeof createClient>>>;
  userId: string;
  imageEntry: FormDataEntryValue | null;
}): Promise<
  | { ok: true; path: string | null }
  | { ok: false; message: string }
> {
  const { supabase, userId, imageEntry } = params;
  if (!(imageEntry instanceof File) || imageEntry.size === 0) {
    return { ok: true, path: null };
  }

  const fileError = validateAnnouncementImageFile(imageEntry);
  if (fileError) {
    return { ok: false, message: fileError };
  }

  const ext = getAnnouncementImageExtension(imageEntry.type);
  if (!ext) {
    return {
      ok: false,
      message: "Please choose a JPG, PNG, or WebP image for the announcement cover.",
    };
  }

  const buffer = await imageEntry.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  if (!hasValidImageMagicBytes(bytes, imageEntry.type)) {
    return {
      ok: false,
      message:
        "The uploaded file does not appear to be a valid JPG, PNG, or WebP image.",
    };
  }

  const normalizedMime =
    imageEntry.type.trim().toLowerCase() === "image/jpg"
      ? "image/jpeg"
      : imageEntry.type.trim().toLowerCase();
  const storagePath = `${userId}/${crypto.randomUUID()}.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from(ANNOUNCEMENT_IMAGES_BUCKET)
    .upload(storagePath, bytes, {
      contentType: normalizedMime,
      upsert: false,
    });

  if (uploadError) {
    return {
      ok: false,
      message:
        uploadError.message || "Could not upload the announcement cover image.",
    };
  }

  return { ok: true, path: storagePath };
}

async function removeAnnouncementImageQuietly(
  supabase: NonNullable<Awaited<ReturnType<typeof createClient>>>,
  storagePath: string | null | undefined
): Promise<void> {
  if (!storagePath) return;
  try {
    const { error } = await supabase.storage
      .from(ANNOUNCEMENT_IMAGES_BUCKET)
      .remove([storagePath]);
    if (error) {
      console.warn("Announcement image cleanup skipped:", error.message);
    }
  } catch (err) {
    console.warn("Announcement image cleanup skipped:", err);
  }
}

// ============================================================================
// ANNOUNCEMENTS (Staff + Admin)
// ============================================================================

export async function createAnnouncementAction(
  rawInput: AnnouncementInput | FormData
): Promise<AdminActionResult> {
  const actor = await requireActor(STAFF_AND_ADMIN_ROLES);
  if (!actor.ok) return { success: false, message: actor.message };

  const isFormData = rawInput instanceof FormData;
  const parsedInput = isFormData
    ? {
        title: String(rawInput.get("title") ?? ""),
        body: String(rawInput.get("body") ?? ""),
        publishNow: rawInput.get("publishNow") === "true",
        imageAlt: String(rawInput.get("imageAlt") ?? "") || undefined,
      }
    : rawInput;

  const parsed = announcementInputSchema.safeParse(parsedInput);
  if (!parsed.success) {
    return {
      success: false,
      message:
        parsed.error.issues[0]?.message ?? "Please review announcement details.",
    };
  }

  const uploadRes = await uploadAnnouncementImageIfPresent({
    supabase: actor.supabase,
    userId: actor.userId,
    imageEntry: isFormData ? rawInput.get("image") : null,
  });
  if (!uploadRes.ok) {
    return { success: false, message: uploadRes.message };
  }

  const uploadedPath = uploadRes.path;
  const cleanedAlt = uploadedPath ? parsed.data.imageAlt?.trim() || null : null;

  const nowIso = new Date().toISOString();
  const { data: created, error } = await actor.supabase
    .from("announcements")
    .insert({
      title: parsed.data.title,
      body: parsed.data.body,
      image_path: uploadedPath,
      image_alt: cleanedAlt,
      posted_by: actor.userId,
      is_published: parsed.data.publishNow,
      published_at: parsed.data.publishNow ? nowIso : null,
    })
    .select("id")
    .single();

  if (error || !created) {
    await removeAnnouncementImageQuietly(actor.supabase, uploadedPath);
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
    metadata: {
      title: parsed.data.title,
      has_image: Boolean(uploadedPath),
    },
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
  rawInput: AnnouncementUpdateInput | FormData
): Promise<AdminActionResult> {
  const actor = await requireActor(STAFF_AND_ADMIN_ROLES);
  if (!actor.ok) return { success: false, message: actor.message };

  const isFormData = rawInput instanceof FormData;
  const removeImage = isFormData && rawInput.get("removeImage") === "true";
  const parsedInput = isFormData
    ? {
        id: String(rawInput.get("id") ?? ""),
        title: String(rawInput.get("title") ?? ""),
        body: String(rawInput.get("body") ?? ""),
        imageAlt: String(rawInput.get("imageAlt") ?? "") || undefined,
      }
    : rawInput;

  const parsed = announcementUpdateSchema.safeParse(parsedInput);
  if (!parsed.success) {
    return {
      success: false,
      message:
        parsed.error.issues[0]?.message ?? "Please review announcement details.",
    };
  }

  const { data: existing, error: fetchError } = await actor.supabase
    .from("announcements")
    .select("id, image_path, image_alt")
    .eq("id", parsed.data.id)
    .single();

  if (fetchError || !existing) {
    return {
      success: false,
      message: "Announcement could not be found.",
    };
  }

  const uploadRes = await uploadAnnouncementImageIfPresent({
    supabase: actor.supabase,
    userId: actor.userId,
    imageEntry: isFormData ? rawInput.get("image") : null,
  });
  if (!uploadRes.ok) {
    return { success: false, message: uploadRes.message };
  }

  const uploadedPath = uploadRes.path;
  let nextImagePath = existing.image_path;
  let nextImageAlt = existing.image_alt;
  let imageAction: "replaced" | "removed" | "unchanged" = "unchanged";

  if (uploadedPath) {
    nextImagePath = uploadedPath;
    nextImageAlt = parsed.data.imageAlt?.trim() || null;
    imageAction = existing.image_path ? "replaced" : "replaced";
  } else if (removeImage) {
    nextImagePath = null;
    nextImageAlt = null;
    if (existing.image_path) {
      imageAction = "removed";
    }
  } else if (nextImagePath && isFormData) {
    nextImageAlt = parsed.data.imageAlt?.trim() || null;
  }

  const { error } = await actor.supabase
    .from("announcements")
    .update({
      title: parsed.data.title,
      body: parsed.data.body,
      image_path: nextImagePath,
      image_alt: nextImageAlt,
    })
    .eq("id", parsed.data.id);

  if (error) {
    await removeAnnouncementImageQuietly(actor.supabase, uploadedPath);
    return {
      success: false,
      message: error.message || "Could not update announcement.",
    };
  }

  if (existing.image_path && existing.image_path !== nextImagePath) {
    await removeAnnouncementImageQuietly(actor.supabase, existing.image_path);
  }

  await tryWriteAdminAuditLog({
    actorId: actor.userId,
    action: "announcement_updated",
    entity: "announcements",
    entityId: parsed.data.id,
    metadata: {
      title: parsed.data.title,
      image_action: imageAction,
    },
  });

  revalidatePhase6Paths();
  return { success: true, message: "Announcement updated." };
}

export async function toggleAnnouncementPublishAction(rawInput: {
  id: string;
  isPublished: boolean;
}): Promise<AdminActionResult> {
  const actor = await requireActor(STAFF_AND_ADMIN_ROLES);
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
  const actor = await requireActor(STAFF_AND_ADMIN_ROLES);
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

const MASS_DAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

function formatMassSlotConflictMessage(
  dayOfWeek: number,
  normalizedTime: string
): string {
  const dayLabel = MASS_DAY_NAMES[dayOfWeek] ?? `Day ${dayOfWeek}`;
  const timeLabel = format24hTimeTo12h(normalizedTime);
  return `A Mass schedule already exists for ${dayLabel} at ${timeLabel}. Please edit or archive the existing slot instead.`;
}

export async function createMassScheduleAction(
  rawInput: MassScheduleInput
): Promise<AdminActionResult> {
  const actor = await requireActor(ADMIN_ROLES);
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
  const { data: existingSlot } = await actor.supabase
    .from("mass_schedules")
    .select("id")
    .eq("day_of_week", parsed.data.dayOfWeek)
    .eq("mass_time", normalizedTime)
    .is("archived_at", null)
    .maybeSingle();

  if (existingSlot) {
    return {
      success: false,
      message: formatMassSlotConflictMessage(
        parsed.data.dayOfWeek,
        normalizedTime
      ),
    };
  }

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
        ? formatMassSlotConflictMessage(parsed.data.dayOfWeek, normalizedTime)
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
  const actor = await requireActor(ADMIN_ROLES);
  if (!actor.ok) return { success: false, message: actor.message };

  const parsed = massScheduleUpdateSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      message:
        parsed.error.issues[0]?.message ?? "Please check mass schedule inputs.",
    };
  }

  const { data: targetRow } = await actor.supabase
    .from("mass_schedules")
    .select("id, archived_at")
    .eq("id", parsed.data.id)
    .maybeSingle();

  if (!targetRow) {
    return { success: false, message: "Mass schedule record not found." };
  }

  if (targetRow.archived_at) {
    return {
      success: false,
      message: "Restore this archived Mass schedule before editing it.",
    };
  }

  const normalizedTime = normalizeTimeWithSeconds(parsed.data.massTime);
  const { data: conflictingSlot } = await actor.supabase
    .from("mass_schedules")
    .select("id")
    .eq("day_of_week", parsed.data.dayOfWeek)
    .eq("mass_time", normalizedTime)
    .is("archived_at", null)
    .neq("id", parsed.data.id)
    .maybeSingle();

  if (conflictingSlot) {
    return {
      success: false,
      message: formatMassSlotConflictMessage(
        parsed.data.dayOfWeek,
        normalizedTime
      ),
    };
  }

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
    .eq("id", parsed.data.id)
    .is("archived_at", null);

  if (error) {
    const duplicate = error.code === "23505";
    return {
      success: false,
      message: duplicate
        ? formatMassSlotConflictMessage(parsed.data.dayOfWeek, normalizedTime)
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
  const actor = await requireActor(ADMIN_ROLES);
  if (!actor.ok) return { success: false, message: actor.message };

  const parsed = idBooleanSchema.safeParse({
    id: rawInput.id,
    value: rawInput.isActive,
  });
  if (!parsed.success) {
    return { success: false, message: "Invalid mass schedule identifier." };
  }

  const { data: targetRow } = await actor.supabase
    .from("mass_schedules")
    .select("id, archived_at")
    .eq("id", parsed.data.id)
    .maybeSingle();

  if (!targetRow) {
    return { success: false, message: "Mass schedule record not found." };
  }

  if (targetRow.archived_at) {
    return {
      success: false,
      message: "Restore this archived Mass schedule before changing its status.",
    };
  }

  const { error } = await actor.supabase
    .from("mass_schedules")
    .update({ is_active: parsed.data.value })
    .eq("id", parsed.data.id)
    .is("archived_at", null);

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

export async function archiveMassScheduleAction(
  rawInput: ArchiveMassScheduleInput
): Promise<AdminActionResult> {
  const actor = await requireActor(ADMIN_ROLES);
  if (!actor.ok) return { success: false, message: actor.message };

  const parsed = archiveMassScheduleSchema.safeParse(rawInput);
  if (!parsed.success) {
    return { success: false, message: "Invalid mass schedule identifier." };
  }

  const { data: targetRow } = await actor.supabase
    .from("mass_schedules")
    .select("id, day_of_week, mass_time, label, archived_at, is_active")
    .eq("id", parsed.data.id)
    .maybeSingle();

  if (!targetRow) {
    return { success: false, message: "Mass schedule record not found." };
  }

  if (parsed.data.archive) {
    if (targetRow.archived_at) {
      return { success: true, message: "Mass schedule is already archived." };
    }

    const { error } = await actor.supabase
      .from("mass_schedules")
      .update({
        archived_at: new Date().toISOString(),
        is_active: false,
      })
      .eq("id", parsed.data.id);

    if (error) {
      return {
        success: false,
        message: error.message || "Could not archive mass schedule.",
      };
    }

    await tryWriteAdminAuditLog({
      actorId: actor.userId,
      action: "mass_schedule_archived",
      entity: "mass_schedules",
      entityId: parsed.data.id,
      oldStatus: targetRow.is_active ? "active" : "inactive",
      newStatus: "archived",
      metadata: {
        day_of_week: targetRow.day_of_week,
        mass_time: targetRow.mass_time,
        label: targetRow.label,
      },
    });

    revalidatePhase6Paths();
    return {
      success: true,
      message:
        "Mass schedule archived and removed from parishioner scheduling.",
    };
  }

  // Restore path: verify no active/paused slot occupies (day_of_week, mass_time)
  if (!targetRow.archived_at) {
    return { success: true, message: "Mass schedule is already active." };
  }

  const { data: conflict } = await actor.supabase
    .from("mass_schedules")
    .select("id")
    .eq("day_of_week", targetRow.day_of_week)
    .eq("mass_time", targetRow.mass_time)
    .is("archived_at", null)
    .neq("id", targetRow.id)
    .maybeSingle();

  if (conflict) {
    const dayLabel =
      MASS_DAY_NAMES[targetRow.day_of_week] ?? `Day ${targetRow.day_of_week}`;
    const timeLabel = format24hTimeTo12h(targetRow.mass_time);
    return {
      success: false,
      message: `Cannot restore: another Mass schedule already exists for ${dayLabel} at ${timeLabel}.`,
    };
  }

  const { error } = await actor.supabase
    .from("mass_schedules")
    .update({
      archived_at: null,
      is_active: false,
    })
    .eq("id", parsed.data.id);

  if (error) {
    const duplicate = error.code === "23505";
    return {
      success: false,
      message: duplicate
        ? formatMassSlotConflictMessage(
            targetRow.day_of_week,
            targetRow.mass_time
          )
        : error.message || "Could not restore mass schedule.",
    };
  }

  await tryWriteAdminAuditLog({
    actorId: actor.userId,
    action: "mass_schedule_restored",
    entity: "mass_schedules",
    entityId: parsed.data.id,
    oldStatus: "archived",
    newStatus: "inactive",
    metadata: {
      day_of_week: targetRow.day_of_week,
      mass_time: targetRow.mass_time,
      label: targetRow.label,
    },
  });

  revalidatePhase6Paths();
  return {
    success: true,
    message:
      "Mass schedule restored as Paused. Click Activate when ready for parishioners.",
  };
}

// ============================================================================
// OFFICE HOURS (Admin only)
// ============================================================================

export async function saveOfficeHoursAction(rawInput: {
  days: OfficeHourDayInput[];
}): Promise<AdminActionResult> {
  const actor = await requireActor(ADMIN_ROLES);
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
  const actor = await requireActor(ADMIN_ROLES);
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
  const actor = await requireActor(ADMIN_ROLES);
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
  const actor = await requireActor(ADMIN_ROLES);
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
  const actor = await requireActor(ADMIN_ROLES);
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
  const actor = await requireActor(ADMIN_ROLES);
  if (!actor.ok) return { success: false, message: actor.message };

  const parsed = updateUserRoleSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Invalid role update request.",
    };
  }

  if (parsed.data.userId === actor.userId && parsed.data.role !== actor.role) {
    return {
      success: false,
      message: "You cannot modify your own role while signed in.",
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

  if (
    !isSuperAdminRole(actor.role) &&
    (isAdminRole(targetProfile.role) || isAdminRole(parsed.data.role))
  ) {
    return {
      success: false,
      message:
        "Only Super Administrators can assign or modify Administrator and Super Administrator roles.",
    };
  }

  if (
    targetProfile.role === "super_admin" &&
    parsed.data.role !== "super_admin"
  ) {
    const { count: superAdminCount } = await actor.supabase
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("role", "super_admin");

    if ((superAdminCount ?? 0) <= 1) {
      return {
        success: false,
        message: "At least one Super Administrator account must remain active.",
      };
    }
  }

  if (
    targetProfile.role === "admin" &&
    !isAdminRole(parsed.data.role)
  ) {
    const { count: adminTierCount } = await actor.supabase
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .in("role", [...ADMIN_ROLES]);

    if ((adminTierCount ?? 0) <= 1) {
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
  const actor = await requireActor(ADMIN_ROLES);
  if (!actor.ok) return { success: false, message: actor.message };

  const parsed = createStaffAccountSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      message:
        parsed.error.issues[0]?.message ?? "Please verify account details.",
    };
  }

  if (!isSuperAdminRole(actor.role) && isAdminRole(parsed.data.role)) {
    return {
      success: false,
      message:
        "Only Super Administrators can create Administrator or Super Administrator accounts.",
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
      mpin_peppered: isMpinPepperConfigured(),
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
