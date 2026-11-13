import { z } from "zod";

export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024; // 5 MB
export const ALLOWED_DOCUMENT_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "application/pdf",
] as const;

export const INTENTION_TYPES = [
  { value: "thanksgiving", label: "Thanksgiving (Pasasalamat)" },
  { value: "healing", label: "Healing & Recovery" },
  { value: "departed_souls", label: "For the Souls of the Departed" },
  { value: "special_intention", label: "Special Intention" },
] as const;

export const baptismalRequestSchema = z.object({
  baptizedFullName: z
    .string()
    .trim()
    .min(2, "Please enter the full name of the baptized person.")
    .max(120, "Name must not exceed 120 characters."),
  approximateBaptismDate: z
    .string()
    .trim()
    .min(2, "Please enter the date or approximate year of baptism.")
    .max(60, "Date description must not exceed 60 characters."),
  fatherName: z
    .string()
    .trim()
    .min(2, "Please enter the father's full name.")
    .max(120, "Name must not exceed 120 characters."),
  motherName: z
    .string()
    .trim()
    .min(2, "Please enter the mother's full name.")
    .max(120, "Name must not exceed 120 characters."),
  purpose: z
    .string()
    .trim()
    .min(3, "Please state the purpose of this certificate request.")
    .max(200, "Purpose must not exceed 200 characters."),
});

export type BaptismalRequestInput = z.infer<typeof baptismalRequestSchema>;

export const massIntentionSchema = z.object({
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
  massDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Please select a valid mass date."),
  massScheduleId: z
    .string()
    .uuid("Please select a valid mass schedule."),
  additionalNotes: z
    .string()
    .trim()
    .max(300, "Notes must not exceed 300 characters.")
    .optional(),
});

export type MassIntentionInput = z.infer<typeof massIntentionSchema>;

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
    .refine(
      (val) =>
        !val || /^(09\d{9}|\+639\d{9}|09\d{2}-\d{3}-\d{4})$/.test(val),
      "Enter a valid Philippine mobile number (e.g., 09171234567)."
    ),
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

