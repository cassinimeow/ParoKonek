import { z } from "zod";
import {
  isStrongMpin,
  MPIN_REGEX,
  WEAK_MPIN_ERROR_MESSAGE,
} from "@/lib/utils/mpin-rules";
import {
  FULL_NAME_ERROR_MESSAGE,
  FULL_NAME_MAX_LENGTH,
  FULL_NAME_MIN_LENGTH,
  isValidFullName,
  isValidMultiPersonNames,
  MULTI_PERSON_NAME_ERROR_MESSAGE,
  normalizeFullName,
  normalizeMultiPersonNames,
} from "@/lib/utils/name";
import type { Json } from "@/types/database";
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
export const MAX_CERTIFICATE_ITEMS = 5;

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
    .transform(normalizeFullName)
    .refine((value) => value.length >= FULL_NAME_MIN_LENGTH, `Please enter ${label}.`)
    .refine(
      (value) => value.length <= 120,
      "Name must not exceed 120 characters."
    )
    .refine((value) => isValidFullName(value, 120), FULL_NAME_ERROR_MESSAGE);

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

const optionalIdTypeField = z
  .string()
  .trim()
  .max(100, "ID type must not exceed 100 characters.")
  .optional();

export const baptismalRequestSchema = z.object({
  baptizedFullName: fullNameField("the full name of the baptized person"),
  approximateBaptismDate: historicalDateField("the date or approximate year of baptism"),
  fatherName: fullNameField("the father's full name"),
  motherName: fullNameField("the mother's full name"),
  purpose: purposeField,
  idType: optionalIdTypeField,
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
  idType: optionalIdTypeField,
});

export type FirstCommunionRequestInput = z.infer<
  typeof firstCommunionRequestSchema
>;

export const confirmationRequestSchema = z.object({
  subjectFullName: fullNameField("the confirmed person's full name"),
  sacramentDate: historicalDateField("the date of Confirmation (Kumpil)"),
  sponsorNames: z
    .string()
    .transform(normalizeMultiPersonNames)
    .refine(
      (value) => value.length === 0 || value.length <= 200,
      "Sponsor names must not exceed 200 characters."
    )
    .refine(
      (value) => value.length === 0 || isValidMultiPersonNames(value, 200),
      MULTI_PERSON_NAME_ERROR_MESSAGE
    )
    .optional(),
  fatherName: fullNameField("the father's full name"),
  motherName: fullNameField("the mother's full name"),
  purpose: purposeField,
  idType: optionalIdTypeField,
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
  idType: optionalIdTypeField,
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
  idType: optionalIdTypeField,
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
  idType: optionalIdTypeField,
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
    .transform(normalizeMultiPersonNames)
    .refine(
      (value) => value.length >= FULL_NAME_MIN_LENGTH,
      "Please enter the name(s) for the mass intention."
    )
    .refine(
      (value) => value.length <= 300,
      "Names must not exceed 300 characters."
    )
    .refine(
      (value) => isValidMultiPersonNames(value, 300),
      MULTI_PERSON_NAME_ERROR_MESSAGE
    ),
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
    .transform(normalizeFullName)
    .refine(
      (value) => value.length >= FULL_NAME_MIN_LENGTH,
      "Full name must be at least 2 characters."
    )
    .refine(
      (value) => value.length <= FULL_NAME_MAX_LENGTH,
      "Full name must not exceed 100 characters."
    )
    .refine(
      (value) => isValidFullName(value, FULL_NAME_MAX_LENGTH),
      FULL_NAME_ERROR_MESSAGE
    ),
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
      .regex(MPIN_REGEX, "Your new MPIN must be exactly 4 digits (0–9).")
      .refine(isStrongMpin, WEAK_MPIN_ERROR_MESSAGE),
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

export type CertificateServiceType =
  | "baptismal_cert"
  | "first_communion_cert"
  | "confirmation_cert"
  | "good_moral_cert"
  | "permission_cert"
  | "no_record_cert";

function readInputString(
  source: FormData | Record<string, string | undefined>,
  key: string
): string {
  if (source instanceof FormData) {
    const val = source.get(key);
    return typeof val === "string" ? val : "";
  }
  const val = source[key];
  return typeof val === "string" ? val : "";
}

function readInputOptionalString(
  source: FormData | Record<string, string | undefined>,
  key: string
): string | undefined {
  if (source instanceof FormData) {
    const val = source.get(key);
    return typeof val === "string" ? val : undefined;
  }
  const val = source[key];
  return typeof val === "string" ? val : undefined;
}

/**
 * Validates and builds the canonical `form_payload` object for any of the 6
 * parish certificate request types from either `FormData` or a plain object.
 */
export function parseCertificateDetailsPayload(
  serviceType: CertificateServiceType,
  source: FormData | Record<string, string | undefined>
):
  | { success: true; payload: Record<string, string> }
  | { success: false; message: string } {
  switch (serviceType) {
    case "baptismal_cert": {
      const parsed = baptismalRequestSchema.safeParse({
        baptizedFullName: readInputString(source, "baptizedFullName"),
        approximateBaptismDate: readInputString(source, "approximateBaptismDate"),
        fatherName: readInputString(source, "fatherName"),
        motherName: readInputString(source, "motherName"),
        purpose: readInputString(source, "purpose"),
        idType: readInputOptionalString(source, "idType"),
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
          id_type: parsed.data.idType ?? "",
        },
      };
    }
    case "first_communion_cert": {
      const parsed = firstCommunionRequestSchema.safeParse({
        subjectFullName: readInputString(source, "subjectFullName"),
        sacramentDate: readInputString(source, "sacramentDate"),
        schoolOrProgram: readInputOptionalString(source, "schoolOrProgram"),
        fatherName: readInputString(source, "fatherName"),
        motherName: readInputString(source, "motherName"),
        purpose: readInputString(source, "purpose"),
        idType: readInputOptionalString(source, "idType"),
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
          id_type: parsed.data.idType ?? "",
        },
      };
    }
    case "confirmation_cert": {
      const parsed = confirmationRequestSchema.safeParse({
        subjectFullName: readInputString(source, "subjectFullName"),
        sacramentDate: readInputString(source, "sacramentDate"),
        sponsorNames: readInputOptionalString(source, "sponsorNames"),
        fatherName: readInputString(source, "fatherName"),
        motherName: readInputString(source, "motherName"),
        purpose: readInputString(source, "purpose"),
        idType: readInputOptionalString(source, "idType"),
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
          id_type: parsed.data.idType ?? "",
        },
      };
    }
    case "good_moral_cert": {
      const parsed = goodMoralRequestSchema.safeParse({
        subjectFullName: readInputString(source, "subjectFullName"),
        birthDate: readInputString(source, "birthDate"),
        parishAddress: readInputString(source, "parishAddress"),
        yearsInParish: readInputOptionalString(source, "yearsInParish"),
        purpose: readInputString(source, "purpose"),
        idType: readInputOptionalString(source, "idType"),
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
          id_type: parsed.data.idType ?? "",
        },
      };
    }
    case "permission_cert": {
      const parsed = permissionRequestSchema.safeParse({
        subjectFullName: readInputString(source, "subjectFullName"),
        targetSacrament: readInputString(source, "targetSacrament"),
        receivingParish: readInputString(source, "receivingParish"),
        targetDate: readInputString(source, "targetDate"),
        purpose: readInputString(source, "purpose"),
        idType: readInputOptionalString(source, "idType"),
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
          id_type: parsed.data.idType ?? "",
        },
      };
    }
    case "no_record_cert": {
      const parsed = noRecordRequestSchema.safeParse({
        subjectFullName: readInputString(source, "subjectFullName"),
        recordScope: readInputString(source, "recordScope"),
        birthDate: readInputString(source, "birthDate"),
        fatherName: readInputString(source, "fatherName"),
        motherName: readInputString(source, "motherName"),
        purpose: readInputString(source, "purpose"),
        idType: readInputOptionalString(source, "idType"),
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
          id_type: parsed.data.idType ?? "",
        },
      };
    }
  }
}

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

export const uploadedCertificateDocumentSchema = z.object({
  entryIndex: z
    .number()
    .int()
    .min(0, "Invalid certificate entry index.")
    .max(MAX_CERTIFICATE_ITEMS - 1, "Invalid certificate entry index."),
  idType: z
    .string()
    .trim()
    .min(2, "Please select or specify the valid ID type.")
    .max(100, "ID type must not exceed 100 characters."),
  storagePath: z
    .string()
    .trim()
    .min(5, "Invalid uploaded document path.")
    .max(400, "Uploaded document path is too long.")
    .refine(
      (path) => !path.includes("..") && !path.startsWith("/"),
      "Invalid uploaded document path."
    ),
  fileName: z
    .string()
    .trim()
    .min(1, "Uploaded file name is missing.")
    .max(200, "File name must not exceed 200 characters."),
  mimeType: z.enum(ALLOWED_DOCUMENT_MIME_TYPES),
  sizeBytes: z
    .number()
    .int()
    .min(1, "Uploaded file cannot be empty.")
    .max(MAX_DOCUMENT_BYTES, "File size must not exceed 5 MB."),
});

export type UploadedCertificateDocumentInput = z.infer<
  typeof uploadedCertificateDocumentSchema
>;

export interface CertificateFormEntry {
  baptizedFullName: string;
  approximateBaptismDate: string;
  subjectFullName: string;
  sacramentDate: string;
  schoolOrProgram: string;
  sponsorNames: string;
  birthDate: string;
  parishAddress: string;
  yearsInParish: string;
  targetSacrament: string;
  receivingParish: string;
  targetDate: string;
  recordScope: string;
  fatherName: string;
  motherName: string;
  purpose: string;
  idType: string;
}

export function createDefaultCertificateEntry(): CertificateFormEntry {
  return {
    baptizedFullName: "",
    approximateBaptismDate: "",
    subjectFullName: "",
    sacramentDate: "",
    schoolOrProgram: "",
    sponsorNames: "",
    birthDate: "",
    parishAddress: "",
    yearsInParish: "",
    targetSacrament: PERMISSION_SACRAMENT_OPTIONS[0],
    receivingParish: "",
    targetDate: "",
    recordScope: NO_RECORD_SCOPE_OPTIONS[0],
    fatherName: "",
    motherName: "",
    purpose: "",
    idType: "",
  };
}

export function getCertificateSchema(serviceType: CertificateServiceType) {
  switch (serviceType) {
    case "baptismal_cert":
      return baptismalRequestSchema;
    case "first_communion_cert":
      return firstCommunionRequestSchema;
    case "confirmation_cert":
      return confirmationRequestSchema;
    case "good_moral_cert":
      return goodMoralRequestSchema;
    case "permission_cert":
      return permissionRequestSchema;
    case "no_record_cert":
      return noRecordRequestSchema;
  }
}

export function getCertificateBatchSchema(serviceType: CertificateServiceType) {
  return z.object({
    entries: z
      .array(getCertificateSchema(serviceType))
      .min(1, "Please add at least one certificate entry.")
      .max(
        MAX_CERTIFICATE_ITEMS,
        `You can request up to ${MAX_CERTIFICATE_ITEMS} certificates per submission.`
      ),
  });
}

function readRecordString(
  raw: Record<string, unknown>,
  key: string
): string | undefined {
  const val = raw[key];
  return typeof val === "string" ? val : undefined;
}

/**
 * Validates an array of 1..MAX_CERTIFICATE_ITEMS entries and builds the
 * backward-compatible `form_payload` JSON object (mirrors `entries[0]` at the
 * top level while storing the full grouped list in `entries`).
 */
export function validateAndBuildCertificateBatchPayload(
  serviceType: CertificateServiceType,
  rawEntries: unknown
):
  | {
      success: true;
      entryCount: number;
      payload: Record<string, Json>;
    }
  | { success: false; message: string } {
  if (!Array.isArray(rawEntries) || rawEntries.length === 0) {
    return {
      success: false,
      message: "Please add at least one certificate entry.",
    };
  }

  if (rawEntries.length > MAX_CERTIFICATE_ITEMS) {
    return {
      success: false,
      message: `You can request up to ${MAX_CERTIFICATE_ITEMS} certificates per submission.`,
    };
  }

  const serializedEntries: Record<string, string>[] = [];
  for (let i = 0; i < rawEntries.length; i += 1) {
    const item = rawEntries[i];
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      return {
        success: false,
        message: `Certificate #${i + 1}: Please check your form details.`,
      };
    }

    const rawRecord = item as Record<string, unknown>;
    const normalizedSource: Record<string, string | undefined> = {
      baptizedFullName: readRecordString(rawRecord, "baptizedFullName"),
      approximateBaptismDate: readRecordString(rawRecord, "approximateBaptismDate"),
      subjectFullName: readRecordString(rawRecord, "subjectFullName"),
      sacramentDate: readRecordString(rawRecord, "sacramentDate"),
      schoolOrProgram: readRecordString(rawRecord, "schoolOrProgram"),
      sponsorNames: readRecordString(rawRecord, "sponsorNames"),
      birthDate: readRecordString(rawRecord, "birthDate"),
      parishAddress: readRecordString(rawRecord, "parishAddress"),
      yearsInParish: readRecordString(rawRecord, "yearsInParish"),
      targetSacrament: readRecordString(rawRecord, "targetSacrament"),
      receivingParish: readRecordString(rawRecord, "receivingParish"),
      targetDate: readRecordString(rawRecord, "targetDate"),
      recordScope: readRecordString(rawRecord, "recordScope"),
      fatherName: readRecordString(rawRecord, "fatherName"),
      motherName: readRecordString(rawRecord, "motherName"),
      purpose: readRecordString(rawRecord, "purpose"),
      idType: readRecordString(rawRecord, "idType"),
    };

    const parsed = parseCertificateDetailsPayload(serviceType, normalizedSource);
    if (!parsed.success) {
      const prefix =
        rawEntries.length > 1 ? `Certificate #${i + 1}: ` : "";
      return {
        success: false,
        message: `${prefix}${parsed.message}`,
      };
    }

    serializedEntries.push(parsed.payload);
  }

  return {
    success: true,
    entryCount: serializedEntries.length,
    payload: {
      ...serializedEntries[0],
      entry_count: serializedEntries.length,
      entries: serializedEntries,
    },
  };
}

function readJsonString(
  record: Record<string, Json | undefined>,
  key: string,
  fallback = ""
): string {
  const val = record[key];
  return typeof val === "string" ? val : fallback;
}

function payloadObjectToFormEntry(
  record: Record<string, Json | undefined>
): CertificateFormEntry {
  const subjectFullName =
    readJsonString(record, "subject_full_name") ||
    readJsonString(record, "baptized_full_name");
  return {
    baptizedFullName:
      readJsonString(record, "baptized_full_name") || subjectFullName,
    approximateBaptismDate: readJsonString(record, "approximate_baptism_date"),
    subjectFullName,
    sacramentDate: readJsonString(record, "sacrament_date"),
    schoolOrProgram: readJsonString(record, "school_or_program"),
    sponsorNames: readJsonString(record, "sponsor_names"),
    birthDate: readJsonString(record, "birth_date"),
    parishAddress: readJsonString(record, "parish_address"),
    yearsInParish: readJsonString(record, "years_in_parish"),
    targetSacrament:
      readJsonString(record, "target_sacrament") ||
      PERMISSION_SACRAMENT_OPTIONS[0],
    receivingParish: readJsonString(record, "receiving_parish"),
    targetDate: readJsonString(record, "target_date"),
    recordScope:
      readJsonString(record, "record_scope") || NO_RECORD_SCOPE_OPTIONS[0],
    fatherName: readJsonString(record, "father_name"),
    motherName: readJsonString(record, "mother_name"),
    purpose: readJsonString(record, "purpose"),
    idType: readJsonString(record, "id_type"),
  };
}

/**
 * Extracts editable certificate entries from stored `service_requests.form_payload`
 * for returned request editing (handles both legacy single and grouped rows).
 */
export function extractCertificateEntriesFromPayload(
  payload: Json
): CertificateFormEntry[] {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return [createDefaultCertificateEntry()];
  }

  const record = payload as Record<string, Json | undefined>;
  const rawEntries = record.entries;
  if (Array.isArray(rawEntries) && rawEntries.length > 0) {
    const mapped: CertificateFormEntry[] = [];
    for (const item of rawEntries) {
      if (item && typeof item === "object" && !Array.isArray(item)) {
        mapped.push(
          payloadObjectToFormEntry(item as Record<string, Json | undefined>)
        );
      }
    }
    if (mapped.length > 0) {
      return mapped.slice(0, MAX_CERTIFICATE_ITEMS);
    }
  }

  return [payloadObjectToFormEntry(record)];
}

