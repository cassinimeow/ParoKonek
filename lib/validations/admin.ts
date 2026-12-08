import { z } from "zod";
import {
  isStrongMpin,
  MPIN_REGEX,
  WEAK_MPIN_ERROR_MESSAGE,
} from "@/lib/utils/mpin-rules";
import { MAX_ANNOUNCEMENT_IMAGE_ALT_CHARS } from "@/lib/utils/announcements";
import {
  isValidOptionalPhMobile,
  PH_MOBILE_ERROR_MESSAGE,
} from "@/lib/utils/phone";

const TIME_24H_REGEX = /^([01]\d|2[0-3]):([0-5]\d)(:[0-5]\d)?$/;
const DATE_ISO_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function normalizeTimeWithSeconds(value: string): string {
  const trimmed = value.trim();
  return trimmed.length === 5 ? `${trimmed}:00` : trimmed;
}

const imageAltSchema = z
  .string()
  .trim()
  .max(
    MAX_ANNOUNCEMENT_IMAGE_ALT_CHARS,
    `Image description cannot exceed ${MAX_ANNOUNCEMENT_IMAGE_ALT_CHARS} characters.`
  )
  .optional();

export const announcementInputSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, "Title must be at least 3 characters.")
    .max(160, "Title cannot exceed 160 characters."),
  body: z
    .string()
    .trim()
    .min(10, "Announcement message must be at least 10 characters.")
    .max(4000, "Announcement message cannot exceed 4,000 characters."),
  publishNow: z.boolean(),
  imageAlt: imageAltSchema,
});

export type AnnouncementInput = z.infer<typeof announcementInputSchema>;

export const announcementUpdateSchema = z.object({
  id: z.string().uuid("Invalid announcement identifier."),
  title: z
    .string()
    .trim()
    .min(3, "Title must be at least 3 characters.")
    .max(160, "Title cannot exceed 160 characters."),
  body: z
    .string()
    .trim()
    .min(10, "Announcement message must be at least 10 characters.")
    .max(4000, "Announcement message cannot exceed 4,000 characters."),
  imageAlt: imageAltSchema,
});

export type AnnouncementUpdateInput = z.infer<typeof announcementUpdateSchema>;

export const massScheduleInputSchema = z.object({
  dayOfWeek: z
    .number()
    .int("Please select a valid day of the week.")
    .min(0, "Please select a valid day of the week.")
    .max(6, "Please select a valid day of the week."),
  massTime: z
    .string()
    .trim()
    .regex(TIME_24H_REGEX, "Please enter a valid 24-hour mass time (HH:MM)."),
  label: z
    .string()
    .trim()
    .min(2, "Label must be at least 2 characters.")
    .max(80, "Label cannot exceed 80 characters.")
    .refine(
      (value) => /\p{L}/u.test(value),
      "Label must include descriptive letters (e.g., Tagalog Mass)."
    ),
  language: z
    .string()
    .trim()
    .min(2, "Language must be at least 2 characters.")
    .max(40, "Language cannot exceed 40 characters.")
    .refine(
      (value) => /^[\p{L}\s/-]+$/u.test(value) && /\p{L}/u.test(value),
      "Language may only contain letters, spaces, hyphens, or slashes."
    ),
  intentionCapacity: z
    .number()
    .int("Intention capacity must be a whole number.")
    .min(1, "Intention capacity must be at least 1.")
    .max(200, "Intention capacity cannot exceed 200."),
  isActive: z.boolean(),
});

export type MassScheduleInput = z.infer<typeof massScheduleInputSchema>;

export const massScheduleUpdateSchema = massScheduleInputSchema.extend({
  id: z.string().uuid("Invalid mass schedule identifier."),
});

export type MassScheduleUpdateInput = z.infer<typeof massScheduleUpdateSchema>;

export const archiveMassScheduleSchema = z.object({
  id: z.string().uuid("Invalid mass schedule identifier."),
  archive: z.boolean(),
});

export type ArchiveMassScheduleInput = z.infer<
  typeof archiveMassScheduleSchema
>;

export const officeHourDaySchema = z
  .object({
    dayOfWeek: z.number().int().min(0).max(6),
    dayName: z.string().trim().min(3).max(20),
    isOpen: z.boolean(),
    openTime: z.string().trim().regex(TIME_24H_REGEX, "Invalid opening time."),
    closeTime: z.string().trim().regex(TIME_24H_REGEX, "Invalid closing time."),
    hasBreak: z.boolean(),
    breakStart: z.string().trim().nullable(),
    breakEnd: z.string().trim().nullable(),
  })
  .superRefine((row, ctx) => {
    const open = normalizeTimeWithSeconds(row.openTime);
    const close = normalizeTimeWithSeconds(row.closeTime);
    if (close <= open) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `${row.dayName}: Closing time must be after opening time.`,
        path: ["closeTime"],
      });
    }

    if (row.hasBreak) {
      if (
        !row.breakStart ||
        !row.breakEnd ||
        !TIME_24H_REGEX.test(row.breakStart) ||
        !TIME_24H_REGEX.test(row.breakEnd)
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `${row.dayName}: Please enter valid break start and end times.`,
          path: ["breakStart"],
        });
        return;
      }

      const bStart = normalizeTimeWithSeconds(row.breakStart);
      const bEnd = normalizeTimeWithSeconds(row.breakEnd);
      if (bEnd <= bStart) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `${row.dayName}: Break end time must be after break start.`,
          path: ["breakEnd"],
        });
      }
      if (bStart < open || bEnd > close) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `${row.dayName}: Lunch break must fall within opening and closing hours.`,
          path: ["breakStart"],
        });
      }
    }
  });

export type OfficeHourDayInput = z.infer<typeof officeHourDaySchema>;

export const officeHoursBatchSchema = z.object({
  days: z.array(officeHourDaySchema).length(7, "All 7 days must be provided."),
});

export const closedDateInputSchema = z.object({
  closedDate: z
    .string()
    .trim()
    .regex(DATE_ISO_REGEX, "Closed date must use YYYY-MM-DD format."),
  reason: z
    .string()
    .trim()
    .min(3, "Reason must be at least 3 characters.")
    .max(160, "Reason cannot exceed 160 characters."),
});

export type ClosedDateInput = z.infer<typeof closedDateInputSchema>;

export const closedDateUpdateSchema = closedDateInputSchema.extend({
  id: z.string().uuid("Invalid closed date identifier."),
});

export type ClosedDateUpdateInput = z.infer<typeof closedDateUpdateSchema>;

export const serviceSettingInputSchema = z.object({
  serviceType: z.enum([
    "baptismal_cert",
    "mass_intention",
    "first_communion_cert",
    "confirmation_cert",
    "good_moral_cert",
    "permission_cert",
    "no_record_cert",
  ]),
  displayName: z
    .string()
    .trim()
    .min(3, "Display name must be at least 3 characters.")
    .max(100, "Display name cannot exceed 100 characters."),
  minLeadDays: z.number().int().min(0).max(30),
  processingWorkingDays: z.number().int().min(0).max(30),
  ticketValidityWorkingDays: z.number().int().min(1).max(60),
  defaultCapacity: z.number().int().min(1).max(200),
  isAcceptingRequests: z.boolean(),
});

export type ServiceSettingInput = z.infer<typeof serviceSettingInputSchema>;

export const updateUserRoleSchema = z.object({
  userId: z.string().uuid("Invalid user identifier."),
  role: z.enum(["parishioner", "staff", "admin", "super_admin"]),
});

export type UpdateUserRoleInput = z.infer<typeof updateUserRoleSchema>;

export const createStaffAccountSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters.")
    .max(100, "Full name cannot exceed 100 characters."),
  email: z
    .string()
    .trim()
    .email("Please enter a valid email address.")
    .max(160),
  contactNumber: z
    .string()
    .trim()
    .refine(isValidOptionalPhMobile, PH_MOBILE_ERROR_MESSAGE),
  role: z.enum(["staff", "admin", "super_admin"]),
  mpin: z
    .string()
    .trim()
    .regex(MPIN_REGEX, "MPIN must be exactly 4 digits.")
    .refine(isStrongMpin, WEAK_MPIN_ERROR_MESSAGE),
});

export type CreateStaffAccountInput = z.infer<typeof createStaffAccountSchema>;

export const REPORT_MONTH_REGEX = /^(all|\d{4}-(0[1-9]|1[0-2]))$/;
