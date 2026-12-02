import { z } from "zod";
import {
  isValidOptionalPhMobile,
  PH_MOBILE_ERROR_MESSAGE,
} from "@/lib/utils/phone";

export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024; // 5 MB
export const ALLOWED_DOCUMENT_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "application/pdf",
] as const;

export const MAX_MASS_INTENTION_NOTES_CHARS = 150;
export const MAX_MASS_INTENTION_ITEMS = 10;

export const INTENTION_TYPES = [
  { value: "thanksgiving", label: "Thanksgiving (Pasasalamat)" },
  { value: "healing", label: "Healing & Recovery" },
  { value: "departed_souls", label: "For the Souls of the Departed" },
  { value: "special_intention", label: "Special Intention" },
] as const;

export const PERMISSION_SACRAMENT_OPTIONS = [
  "Baptism",
  "First Holy Communion",
  "Confirmation (Kumpil)",
  "Marriage (Matrimony)",
  "Other Sacrament",
] as const;

export const NO_RECORD_SCOPE_OPTIONS = [
  "No Baptismal Record",
  "No First Communion Record",
  "No Baptismal & First Communion Record",
] as const;

const purposeField = z
  .string()
  .trim()
  .min(3, "Please choose or specify the purpose of this certificate request.")
  .max(200, "Purpose must not exceed 200 characters.");

const fullNameField = (label: string) =>
  z
    .string()
    .trim()
    .min(2, `Please enter ${label}.`)
    .max(120, "Name must not exceed 120 characters.");

const historicalDateField = (label: string) =>
  z
    .string()
    .trim()
    .min(2, `Please select ${label}.`)
    .max(60, "Date value must not exceed 60 characters.");

const exactDateField = (label: string) =>
  z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, `Please select a valid ${label} from the calendar.`);

export const baptismalRequestSchema = z.object({
  baptizedFullName: fullNameField("the full name of the baptized person"),
  approximateBaptismDate: historicalDateField("the date or approximate year of baptism"),
  fatherName: fullNameField("the father's full name"),
  motherName: fullNameField("the mother's full name"),
  purpose: purposeField,
});

export type BaptismalRequestInput = z.infer<typeof baptismalRequestSchema>;

export const firstCommunionRequestSchema = z.object({
  subjectFullName: fullNameField("the communicant's full name"),
  sacramentDate: historicalDateField("the date of 1st Communion"),
  schoolOrProgram: z
    .string()
    .trim()
    .max(120, "School or parish program must not exceed 120 characters.")
    .optional(),
  fatherName: fullNameField("the father's full name"),
  motherName: fullNameField("the mother's full name"),
  purpose: purposeField,
});

export type FirstCommunionRequestInput = z.infer<
  typeof firstCommunionRequestSchema
>;

export const confirmationRequestSchema = z.object({
  subjectFullName: fullNameField("the confirmed person's full name"),
  sacramentDate: historicalDateField("the date of Confirmation (Kumpil)"),
  sponsorNames: z
    .string()
    .trim()
    .max(200, "Sponsor names must not exceed 200 characters.")
    .optional(),
  fatherName: fullNameField("the father's full name"),
  motherName: fullNameField("the mother's full name"),
  purpose: purposeField,
});

export type ConfirmationRequestInput = z.infer<
  typeof confirmationRequestSchema
>;

export const goodMoralRequestSchema = z.object({
  subjectFullName: fullNameField("your full name"),
  birthDate: exactDateField("date of birth"),
  parishAddress: z
    .string()
    .trim()
    .min(5, "Please enter your current parish or barangay address.")
    .max(200, "Address must not exceed 200 characters."),
  yearsInParish: z
    .string()
    .trim()
    .max(40, "Residency duration must not exceed 40 characters.")
    .optional(),
  purpose: purposeField,
});

export type GoodMoralRequestInput = z.infer<typeof goodMoralRequestSchema>;

export const permissionRequestSchema = z.object({
  subjectFullName: fullNameField("the recipient's full name"),
  targetSacrament: z
    .string()
    .trim()
    .min(2, "Please select the sacrament being permitted.")
    .max(80),
  receivingParish: z
    .string()
    .trim()
    .min(3, "Please enter the receiving or host parish name.")
    .max(160, "Parish name must not exceed 160 characters."),
  targetDate: exactDateField("target sacrament date"),
  purpose: purposeField,
});

export type PermissionRequestInput = z.infer<typeof permissionRequestSchema>;

export const noRecordRequestSchema = z.object({
  subjectFullName: fullNameField("the full name to be certified"),
  recordScope: z
    .string()
    .trim()
    .min(3, "Please select which record type to certify.")
    .max(100),
  birthDate: exactDateField("date of birth"),
  fatherName: fullNameField("the father's full name"),
  motherName: fullNameField("the mother's full name"),
  purpose: purposeField,
});

export type NoRecordRequestInput = z.infer<typeof noRecordRequestSchema>;

export const massIntentionItemSchema = z.object({
  intentionType: z.enum([
    "thanksgiving",
    "healing",
    "departed_souls",
    "special_intention",
  ]),
  intentionNames: z
    .string()
    .trim()
    .min(2, "Please enter the name(s) for the mass intention.")
    .max(300, "Names must not exceed 300 characters."),
  massDate: exactDateField("preferred mass date"),
  massScheduleId: z
    .string()
    .uuid("Please select a valid mass schedule."),
  additionalNotes: z
    .string()
    .trim()
    .max(
      MAX_MASS_INTENTION_NOTES_CHARS,
      `Additional notes must not exceed ${MAX_MASS_INTENTION_NOTES_CHARS} characters.`
    )
    .optional(),
});

export type MassIntentionItemInput = z.infer<typeof massIntentionItemSchema>;

export const massIntentionSchema = massIntentionItemSchema;
export type MassIntentionInput = MassIntentionItemInput;

export const massIntentionBatchSchema = z.object({
  items: z
    .array(massIntentionItemSchema)
    .min(1, "Please add at least one Mass intention.")
    .max(
      MAX_MASS_INTENTION_ITEMS,
      `You can submit up to ${MAX_MASS_INTENTION_ITEMS} Mass intentions at once.`
    ),
});

export type MassIntentionBatchInput = z.infer<typeof massIntentionBatchSchema>;

export const profileUpdateSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters.")
    .max(100, "Full name must not exceed 100 characters."),
  contactNumber: z
    .string()
    .trim()
    .optional()
    .refine(isValidOptionalPhMobile, PH_MOBILE_ERROR_MESSAGE),
});

export type ProfileUpdateInput = z.infer<typeof profileUpdateSchema>;

export const changeMpinSchema = z
  .object({
    otpCode: z
      .string()
      .trim()
      .regex(
        /^\d{6,8}$/,
        "Please enter the 6 to 8-digit verification code sent to your email."
      ),
    newMpin: z
      .string()
      .trim()
      .regex(/^\d{4}$/, "Your new MPIN must be exactly 4 digits (0–9)."),
    confirmNewMpin: z
      .string()
      .trim()
      .min(1, "Please confirm your new 4-digit MPIN."),
  })
  .refine((data) => data.newMpin === data.confirmNewMpin, {
    path: ["confirmNewMpin"],
    message: "New 4-digit MPINs do not match.",
  });

export type ChangeMpinInput = z.infer<typeof changeMpinSchema>;

export function validateDocumentFile(file: File): string | null {
  if (!file || file.size === 0) {
    return "Please attach a valid government ID (JPG, PNG, or PDF).";
  }
  if (
    !ALLOWED_DOCUMENT_MIME_TYPES.includes(
      file.type as (typeof ALLOWED_DOCUMENT_MIME_TYPES)[number]
    )
  ) {
    return "Only JPG, PNG, or PDF files are accepted.";
  }
  if (file.size > MAX_DOCUMENT_BYTES) {
    return "File size must not exceed 5 MB.";
  }
  return null;
}

