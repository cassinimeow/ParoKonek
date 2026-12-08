import { getParishServiceByType } from "@/lib/constants/parish";
import { INTENTION_TYPES } from "@/lib/validations/requests";
import type {
  DocumentReviewStatus,
  Json,
  QueueStatus,
  RequestStatus,
  ServiceCategory,
  ServiceType,
  SubmissionChannel,
  TicketStatus,
} from "@/types/database";

export const REQUEST_STATUS_BADGE: Record<RequestStatus, string> = {
  pending: "bg-secondary text-secondary-foreground",
  under_review: "bg-info/15 text-info",
  returned: "bg-warning/15 text-warning",
  approved: "bg-success/15 text-success",
  completed: "bg-success/15 text-success",
  declined: "bg-destructive/15 text-destructive",
  expired: "bg-muted text-muted-foreground",
  cancelled: "bg-muted text-muted-foreground",
};

export const TICKET_STATUS_BADGE: Record<TicketStatus, string> = {
  active: "bg-success/15 text-success",
  used: "bg-info/15 text-info",
  expired: "bg-muted text-muted-foreground",
};

export const QUEUE_STATUS_BADGE: Record<QueueStatus, string> = {
  waiting: "bg-secondary text-secondary-foreground",
  now_serving: "bg-primary text-primary-foreground",
  completed: "bg-success/15 text-success",
  skipped: "bg-warning/15 text-warning",
};

export function formatQueueStatus(status: QueueStatus): string {
  switch (status) {
    case "now_serving":
      return "Now Serving";
    case "waiting":
      return "Waiting";
    case "completed":
      return "Completed";
    case "skipped":
      return "Skipped";
  }
}

export function resolveRequesterInfo(
  req: {
    user_id: string | null;
    submission_channel?: SubmissionChannel | null;
    walk_in_full_name?: string | null;
    walk_in_email?: string | null;
    walk_in_contact_number?: string | null;
  },
  profileMap: Map<
    string,
    {
      full_name: string;
      email?: string | null;
      contact_number?: string | null;
    }
  >
): {
  fullName: string;
  email: string | null;
  contactNumber: string | null;
  isWalkIn: boolean;
} {
  const isWalkIn = req.submission_channel === "walk_in";
  if (isWalkIn) {
    return {
      fullName: req.walk_in_full_name?.trim() || "Walk-In Guest",
      email: req.walk_in_email?.trim() || null,
      contactNumber: req.walk_in_contact_number?.trim() || null,
      isWalkIn: true,
    };
  }
  const profile = req.user_id ? profileMap.get(req.user_id) : undefined;
  return {
    fullName: profile?.full_name ?? "Parishioner",
    email: profile?.email ?? null,
    contactNumber: profile?.contact_number ?? null,
    isWalkIn: false,
  };
}

export function isTicketPastValidUntil(
  validUntilIso: string,
  now: Date = new Date()
): boolean {
  const expiryMs = new Date(validUntilIso).getTime();
  if (Number.isNaN(expiryMs)) return false;
  return now.getTime() > expiryMs;
}

export function formatRequestStatus(status: string): string {
  return status.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export function formatServiceTypeLabel(serviceType: ServiceType): string {
  return getParishServiceByType(serviceType).shortLabel;
}

export function getServiceCategory(serviceType: ServiceType): ServiceCategory {
  return getParishServiceByType(serviceType).category;
}

export function isCertificateServiceType(serviceType: ServiceType): boolean {
  return serviceType !== "mass_intention";
}

export function extractDocumentSlotKey(label: string): string {
  const match = label.match(/^Certificate #(\d+)\b/i);
  if (match?.[1]) {
    return `cert-${match[1]}`;
  }
  return "default";
}

/**
 * Determines whether uploaded requirement documents block staff approval.
 * Evaluates per certificate slot (e.g. `Certificate #1`, `Certificate #2`, or
 * default) so rejecting any slot blocks approval until reversed back to
 * Accepted or Pending, or until a replacement document for that slot is Accepted.
 */
export function getDocumentApprovalBlockReason(
  docs: ReadonlyArray<{
    label?: string;
    review_status: DocumentReviewStatus;
    uploaded_at: string;
  }>
): string | null {
  if (docs.length === 0) return null;

  const bySlot = new Map<
    string,
    Array<{ review_status: DocumentReviewStatus; uploaded_at: string }>
  >();

  for (const doc of docs) {
    const slotKey = extractDocumentSlotKey(doc.label ?? "");
    const list = bySlot.get(slotKey) ?? [];
    list.push({
      review_status: doc.review_status,
      uploaded_at: doc.uploaded_at,
    });
    bySlot.set(slotKey, list);
  }

  for (const [, slotDocs] of bySlot) {
    const sorted = [...slotDocs].sort((a, b) =>
      a.uploaded_at.localeCompare(b.uploaded_at)
    );
    const latestDoc = sorted[sorted.length - 1];
    const hasAnyRejected = sorted.some((d) => d.review_status === "rejected");

    if (latestDoc.review_status === "rejected") {
      return "Approval is disabled because an uploaded document is marked Rejected. Choose Return or Decline, or reverse the document status to Accepted or Pending if rejected by mistake.";
    }

    if (hasAnyRejected && latestDoc.review_status !== "accepted") {
      return "A previously rejected document has a replacement upload that is not Accepted yet. Review and Accept the latest replacement document before approving, or choose Return or Decline.";
    }
  }

  return null;
}

export interface PayloadMassIntentionEntry {
  intentionType: string;
  intentionNames: string;
  massDate: string;
  massScheduleId: string;
  massScheduleLabel?: string;
  additionalNotes: string;
}

export function readMassIntentionEntries(
  payload: Json,
  fallback?: { massDate?: string | null; massScheduleId?: string | null }
): PayloadMassIntentionEntry[] {
  if (payload && typeof payload === "object" && !Array.isArray(payload)) {
    const record = payload as Record<string, Json | undefined>;
    const rawItems = record.items;
    if (Array.isArray(rawItems) && rawItems.length > 0) {
      const parsed: PayloadMassIntentionEntry[] = [];
      for (const entry of rawItems) {
        if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
        const e = entry as Record<string, Json | undefined>;
        parsed.push({
          intentionType:
            typeof e.intention_type === "string"
              ? e.intention_type
              : "special_intention",
          intentionNames:
            typeof e.intention_names === "string" ? e.intention_names : "—",
          massDate:
            typeof e.mass_date === "string"
              ? e.mass_date
              : (fallback?.massDate ?? ""),
          massScheduleId:
            typeof e.mass_schedule_id === "string"
              ? e.mass_schedule_id
              : (fallback?.massScheduleId ?? ""),
          massScheduleLabel:
            typeof e.mass_schedule_label === "string"
              ? e.mass_schedule_label
              : undefined,
          additionalNotes:
            typeof e.additional_notes === "string" ? e.additional_notes : "",
        });
      }
      if (parsed.length > 0) return parsed;
    }

    // Backward-compatible legacy single-intention form_payload
    const singleType = readPayloadString(payload, "intention_type", "");
    const singleNames = readPayloadString(payload, "intention_names", "");
    if (singleType || singleNames) {
      return [
        {
          intentionType: singleType || "special_intention",
          intentionNames: singleNames || "—",
          massDate: fallback?.massDate ?? "",
          massScheduleId: fallback?.massScheduleId ?? "",
          additionalNotes: readPayloadString(payload, "additional_notes", ""),
        },
      ];
    }
  }
  return [];
}

export interface CertificateDisplayEntry {
  subjectName: string;
  purpose: string;
  pairs: { label: string; value: string; fullWidth?: boolean }[];
}

function readSingleCertificateSubjectName(payload: Json): string {
  const subject = readPayloadString(payload, "subject_full_name", "");
  if (subject) return subject;
  return readPayloadString(payload, "baptized_full_name", "—");
}

function getRawCertificateEntryObjects(payload: Json): Json[] {
  if (payload && typeof payload === "object" && !Array.isArray(payload)) {
    const record = payload as Record<string, Json | undefined>;
    const rawEntries = record.entries;
    if (Array.isArray(rawEntries) && rawEntries.length > 0) {
      const validEntries = rawEntries.filter(
        (item): item is Record<string, Json | undefined> =>
          Boolean(item && typeof item === "object" && !Array.isArray(item))
      );
      if (validEntries.length > 0) {
        return validEntries;
      }
    }
  }
  return [payload];
}

export function readCertificateEntryCount(payload: Json): number {
  return getRawCertificateEntryObjects(payload).length;
}

export function readCertificateEntries(
  serviceType: ServiceType,
  payload: Json
): CertificateDisplayEntry[] {
  return getRawCertificateEntryObjects(payload).map((entryPayload) => ({
    subjectName: readSingleCertificateSubjectName(entryPayload),
    purpose: readPayloadString(entryPayload, "purpose"),
    pairs: getCertificateDetailPairs(serviceType, entryPayload),
  }));
}

export function readCertificateAllSubjectNames(payload: Json): string {
  return getRawCertificateEntryObjects(payload)
    .map((entryPayload) => readSingleCertificateSubjectName(entryPayload))
    .filter((name) => name !== "—")
    .join(", ");
}

export function readCertificateSubjectName(payload: Json): string {
  const entries = getRawCertificateEntryObjects(payload);
  const firstName = readSingleCertificateSubjectName(entries[0] ?? payload);
  if (entries.length > 1) {
    return `${firstName} (+${entries.length - 1} more)`;
  }
  return firstName;
}

export function getCertificateDetailPairs(
  serviceType: ServiceType,
  payload: Json
): { label: string; value: string; fullWidth?: boolean }[] {
  const purpose = readPayloadString(payload, "purpose");
  const idType = readPayloadString(payload, "id_type", "");
  const idTypePair = idType ? [{ label: "Valid ID Type", value: idType }] : [];

  switch (serviceType) {
    case "baptismal_cert":
      return [
        {
          label: "Baptized Person's Full Name",
          value: readPayloadString(payload, "baptized_full_name"),
        },
        {
          label: "Date / Approximate Date of Baptism",
          value: readPayloadString(payload, "approximate_baptism_date"),
        },
        {
          label: "Father's Name",
          value: readPayloadString(payload, "father_name"),
        },
        {
          label: "Mother's Name",
          value: readPayloadString(payload, "mother_name"),
        },
        { label: "Purpose of Request", value: purpose, fullWidth: true },
        ...idTypePair,
      ];
    case "first_communion_cert":
      return [
        {
          label: "Communicant's Full Name",
          value: readSingleCertificateSubjectName(payload),
        },
        {
          label: "Date of 1st Communion",
          value: readPayloadString(payload, "sacrament_date"),
        },
        {
          label: "Father's Name",
          value: readPayloadString(payload, "father_name"),
        },
        {
          label: "Mother's Name",
          value: readPayloadString(payload, "mother_name"),
        },
        ...(readPayloadString(payload, "school_or_program", "")
          ? [
              {
                label: "School / Parish Program",
                value: readPayloadString(payload, "school_or_program"),
                fullWidth: true,
              },
            ]
          : []),
        { label: "Purpose of Request", value: purpose, fullWidth: true },
        ...idTypePair,
      ];
    case "confirmation_cert":
      return [
        {
          label: "Confirmed Person's Full Name",
          value: readSingleCertificateSubjectName(payload),
        },
        {
          label: "Date of Confirmation (Kumpil)",
          value: readPayloadString(payload, "sacrament_date"),
        },
        {
          label: "Father's Name",
          value: readPayloadString(payload, "father_name"),
        },
        {
          label: "Mother's Name",
          value: readPayloadString(payload, "mother_name"),
        },
        ...(readPayloadString(payload, "sponsor_names", "")
          ? [
              {
                label: "Sponsors (Ninong / Ninang)",
                value: readPayloadString(payload, "sponsor_names"),
                fullWidth: true,
              },
            ]
          : []),
        { label: "Purpose of Request", value: purpose, fullWidth: true },
        ...idTypePair,
      ];
    case "good_moral_cert":
      return [
        {
          label: "Full Name",
          value: readSingleCertificateSubjectName(payload),
        },
        {
          label: "Date of Birth",
          value: readPayloadString(payload, "birth_date"),
        },
        {
          label: "Current Parish / Barangay Address",
          value: readPayloadString(payload, "parish_address"),
          fullWidth: true,
        },
        ...(readPayloadString(payload, "years_in_parish", "")
          ? [
              {
                label: "Years in Parish / Residency",
                value: readPayloadString(payload, "years_in_parish"),
              },
            ]
          : []),
        { label: "Purpose of Request", value: purpose, fullWidth: true },
        ...idTypePair,
      ];
    case "permission_cert":
      return [
        {
          label: "Recipient's Full Name",
          value: readSingleCertificateSubjectName(payload),
        },
        {
          label: "Sacrament Being Permitted",
          value: readPayloadString(payload, "target_sacrament"),
        },
        {
          label: "Receiving / Host Parish",
          value: readPayloadString(payload, "receiving_parish"),
        },
        {
          label: "Target Sacrament Date",
          value: readPayloadString(payload, "target_date"),
        },
        { label: "Purpose of Request", value: purpose, fullWidth: true },
        ...idTypePair,
      ];
    case "no_record_cert":
      return [
        {
          label: "Full Name to Certify",
          value: readSingleCertificateSubjectName(payload),
        },
        {
          label: "Record Scope",
          value: readPayloadString(payload, "record_scope"),
        },
        {
          label: "Date of Birth",
          value: readPayloadString(payload, "birth_date"),
        },
        {
          label: "Father's Name",
          value: readPayloadString(payload, "father_name"),
        },
        {
          label: "Mother's Name",
          value: readPayloadString(payload, "mother_name"),
        },
        { label: "Purpose of Request", value: purpose, fullWidth: true },
        ...idTypePair,
      ];
    default:
      return [
        { label: "Purpose of Request", value: purpose, fullWidth: true },
        ...idTypePair,
      ];
  }
}

export function formatIntentionTypeLabel(value: string): string {
  const match = INTENTION_TYPES.find((item) => item.value === value);
  return match?.label ?? formatRequestStatus(value);
}

export function formatManilaTimestamp(iso: string | null): string {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("en-PH", {
    timeZone: "Asia/Manila",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function format24hTimeTo12h(timeStr: string): string {
  const [hourRaw, minuteRaw] = timeStr.split(":");
  const hourNum = Number(hourRaw);
  const minute = minuteRaw ?? "00";
  if (Number.isNaN(hourNum)) return timeStr;
  const suffix = hourNum >= 12 ? "PM" : "AM";
  const hour12 = hourNum % 12 === 0 ? 12 : hourNum % 12;
  return `${hour12}:${minute} ${suffix}`;
}

export function readPayloadString(
  payload: Json,
  key: string,
  fallback = "—"
): string {
  if (payload && typeof payload === "object" && !Array.isArray(payload)) {
    const val = (payload as Record<string, Json | undefined>)[key];
    if (typeof val === "string" && val.trim().length > 0) {
      return val.trim();
    }
  }
  return fallback;
}
