import { z } from "zod";
import {
  FULL_NAME_ERROR_MESSAGE,
  FULL_NAME_MIN_LENGTH,
  isValidFullName,
  normalizeFullName,
} from "@/lib/utils/name";
import {
  normalizePhMobileToE164,
  PH_MOBILE_E164_REGEX,
  PH_MOBILE_ERROR_MESSAGE,
} from "@/lib/utils/phone";
import { massIntentionBatchSchema } from "@/lib/validations/requests";
import { MAX_STAFF_REMARKS_CHARS } from "@/lib/validations/staff";

export const WALK_IN_CERTIFICATE_SERVICE_TYPES = [
  "baptismal_cert",
  "first_communion_cert",
  "confirmation_cert",
  "good_moral_cert",
  "permission_cert",
  "no_record_cert",
] as const;

export const walkInGuestInfoSchema = z.object({
  fullName: z
    .string()
    .transform(normalizeFullName)
    .refine(
      (value) => value.length >= FULL_NAME_MIN_LENGTH,
      "Please enter the requester's full name (at least 2 characters)."
    )
    .refine(
      (value) => value.length <= 120,
      "Full name must not exceed 120 characters."
    )
    .refine(
      (value) => isValidFullName(value, 120),
      FULL_NAME_ERROR_MESSAGE
    ),
  contactNumber: z
    .string()
    .trim()
    .transform((value) => normalizePhMobileToE164(value))
    .refine(
      (value) => PH_MOBILE_E164_REGEX.test(value),
      PH_MOBILE_ERROR_MESSAGE
    ),
  email: z
    .string()
    .trim()
    .optional()
    .refine(
      (value) => !value || z.string().email().safeParse(value).success,
      "Please enter a valid email address or leave it blank."
    ),
});

export type WalkInGuestInfoInput = z.infer<typeof walkInGuestInfoSchema>;

export const walkInCertificateSubmissionSchema = z.object({
  serviceType: z.enum(WALK_IN_CERTIFICATE_SERVICE_TYPES),
  guest: walkInGuestInfoSchema,
  details: z.record(z.string(), z.string().optional()),
});

export type WalkInCertificateSubmissionInput = z.infer<
  typeof walkInCertificateSubmissionSchema
>;

export const walkInMassIntentionSubmissionSchema = z.object({
  guest: walkInGuestInfoSchema,
  items: massIntentionBatchSchema.shape.items,
});

export type WalkInMassIntentionSubmissionInput = z.infer<
  typeof walkInMassIntentionSubmissionSchema
>;

export const walkInQueueActionSchema = z.object({
  requestId: z.string().uuid("Invalid service request ID."),
  queueStatus: z.enum(["waiting", "now_serving", "skipped"]),
});

export type WalkInQueueActionInput = z.infer<typeof walkInQueueActionSchema>;

export const walkInCounterCompleteSchema = z.object({
  requestId: z.string().uuid("Invalid service request ID."),
  physicalIdVerified: z.boolean(),
  amountReceived: z
    .union([
      z
        .number()
        .min(0, "Amount must be zero or greater.")
        .max(100000, "Amount exceeds maximum allowed limit."),
      z.null(),
    ])
    .optional(),
  staffRemarks: z
    .string()
    .trim()
    .max(
      MAX_STAFF_REMARKS_CHARS,
      `Staff remarks must not exceed ${MAX_STAFF_REMARKS_CHARS} characters.`
    )
    .optional(),
});

export type WalkInCounterCompleteInput = z.infer<
  typeof walkInCounterCompleteSchema
>;

export const onlineClaimCheckInSchema = z.object({
  code: z
    .string()
    .trim()
    .transform((value) => value.toUpperCase().replace(/\s+/g, ""))
    .refine(
      (value) => value.length >= 4 && value.length <= 40,
      "Please enter your QR ticket code (PKT-...) or request reference (PK-...)."
    )
    .refine(
      (value) => /^[A-Z0-9-]+$/.test(value),
      "Ticket or reference codes may only contain letters, numbers, and hyphens."
    ),
});

export type OnlineClaimCheckInInput = z.infer<typeof onlineClaimCheckInSchema>;
