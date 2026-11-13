import { INTENTION_TYPES } from "@/lib/validations/requests";
import type {
  Json,
  RequestStatus,
  ServiceType,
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
  return serviceType === "baptismal_cert"
    ? "Baptismal Certificate"
    : "Mass Intention";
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
