import {
  formatManilaTimestamp,
  formatServiceTypeLabel,
  isCertificateServiceType,
  readCertificateSubjectName,
  readMassIntentionEntries,
} from "@/lib/utils/requests-display";
import type { Json, RequestStatus, ServiceType, TicketStatus } from "@/types/database";

export const ALL_REPORT_SERVICE_TYPES: readonly ServiceType[] = [
  "baptismal_cert",
  "mass_intention",
  "first_communion_cert",
  "confirmation_cert",
  "good_moral_cert",
  "permission_cert",
  "no_record_cert",
] as const;

export type ReportServiceFilter = "all" | "certificates" | ServiceType;

export function normalizeReportServiceFilter(raw: string): ReportServiceFilter {
  if (raw === "certificates") return "certificates";
  if ((ALL_REPORT_SERVICE_TYPES as readonly string[]).includes(raw)) {
    return raw as ServiceType;
  }
  return "all";
}

export interface ReportRequestRecord {
  id: string;
  reference_no: string;
  user_id: string | null;
  submission_channel?: string | null;
  walk_in_full_name?: string | null;
  walk_in_email?: string | null;
  counter_amount_received?: number | null;
  counter_completed_at?: string | null;
  service_type: ServiceType;
  status: RequestStatus;
  mass_date: string | null;
  claim_date: string | null;
  reviewed_at: string | null;
  form_payload: Json;
  created_at: string;
}

export interface ReportTicketRecord {
  request_id: string;
  ticket_code: string;
  status: TicketStatus;
  valid_until: string;
  amount_received: number | null;
  scanned_at: string | null;
}

export interface ReportProfileRecord {
  id: string;
  full_name: string;
  email: string;
  contact_number: string | null;
}

export interface MonthlyTrendPoint {
  monthKey: string;
  label: string;
  totalRequests: number;
  certificateCount: number;
  massIntentionCount: number;
  completedCount: number;
  amountCollected: number;
}

export interface MonthlyReportSummary {
  periodKey: string;
  periodLabel: string;
  totalRequests: number;
  certificateCount: number;
  massIntentionCount: number;
  totalIntentionEntries: number;
  completedCount: number;
  approvedCount: number;
  inProgressCount: number;
  declinedOrExpiredCount: number;
  completionRatePercent: number;
  totalAmountCollected: number;
  settledWithAmountCount: number;
  statusCounts: Record<RequestStatus, number>;
  serviceTypeCounts: Record<ServiceType, number>;
  intentionCounts: Record<string, number>;
  trend: MonthlyTrendPoint[];
}

const MONTH_NAME_FORMATTER = new Intl.DateTimeFormat("en-PH", {
  timeZone: "Asia/Manila",
  month: "long",
  year: "numeric",
});

const MONTH_SHORT_FORMATTER = new Intl.DateTimeFormat("en-PH", {
  timeZone: "Asia/Manila",
  month: "short",
  year: "numeric",
});

const MANILA_YEAR_MONTH_FORMATTER = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Manila",
  year: "numeric",
  month: "2-digit",
});

export function getManilaCurrentMonthKey(): string {
  return MANILA_YEAR_MONTH_FORMATTER.format(new Date()).slice(0, 7);
}

export function getManilaMonthKeyFromTimestamp(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return "";
  return MANILA_YEAR_MONTH_FORMATTER.format(date).slice(0, 7);
}

export function formatMonthKeyLabel(monthKey: string, short = false): string {
  if (monthKey === "all") return "All Recorded Months";
  const [yStr, mStr] = monthKey.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  if (!y || !m) return monthKey;
  const dt = new Date(Date.UTC(y, m - 1, 15, 12, 0, 0));
  return (short ? MONTH_SHORT_FORMATTER : MONTH_NAME_FORMATTER).format(dt);
}

export function buildRecentMonthOptions(
  rows: ReportRequestRecord[],
  minMonths = 6
): { value: string; label: string }[] {
  const set = new Set<string>();
  const current = getManilaCurrentMonthKey();
  set.add(current);

  const [curYear, curMonth] = current.split("-").map(Number);
  if (curYear && curMonth) {
    for (let i = 1; i < minMonths; i += 1) {
      const dt = new Date(Date.UTC(curYear, curMonth - 1 - i, 15, 12, 0, 0));
      const y = dt.getUTCFullYear();
      const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
      set.add(`${y}-${m}`);
    }
  }

  for (const row of rows) {
    const key = getManilaMonthKeyFromTimestamp(row.created_at);
    if (key) set.add(key);
  }

  return Array.from(set)
    .sort((a, b) => b.localeCompare(a))
    .map((key) => ({ value: key, label: formatMonthKeyLabel(key) }));
}

export function filterRequestsByMonth(
  rows: ReportRequestRecord[],
  monthKey: string
): ReportRequestRecord[] {
  if (monthKey === "all") return rows;
  return rows.filter(
    (row) => getManilaMonthKeyFromTimestamp(row.created_at) === monthKey
  );
}

export function buildMonthlyReportSummary(
  allRows: ReportRequestRecord[],
  ticketByRequestId: Map<string, ReportTicketRecord>,
  selectedMonth: string
): MonthlyReportSummary {
  const periodRows = filterRequestsByMonth(allRows, selectedMonth);

  const statusCounts: Record<RequestStatus, number> = {
    pending: 0,
    under_review: 0,
    returned: 0,
    approved: 0,
    completed: 0,
    declined: 0,
    expired: 0,
    cancelled: 0,
  };

  const intentionCounts: Record<string, number> = {
    thanksgiving: 0,
    healing: 0,
    departed_souls: 0,
    special_intention: 0,
  };

  const serviceTypeCounts: Record<ServiceType, number> = {
    baptismal_cert: 0,
    mass_intention: 0,
    first_communion_cert: 0,
    confirmation_cert: 0,
    good_moral_cert: 0,
    permission_cert: 0,
    no_record_cert: 0,
  };

  let certificateCount = 0;
  let massIntentionCount = 0;
  let totalIntentionEntries = 0;
  let totalAmountCollected = 0;
  let settledWithAmountCount = 0;

  for (const row of periodRows) {
    statusCounts[row.status] = (statusCounts[row.status] ?? 0) + 1;
    serviceTypeCounts[row.service_type] =
      (serviceTypeCounts[row.service_type] ?? 0) + 1;

    if (isCertificateServiceType(row.service_type)) {
      certificateCount += 1;
    } else {
      massIntentionCount += 1;
      const entries = readMassIntentionEntries(row.form_payload, {
        massDate: row.mass_date,
      });
      for (const entry of entries) {
        const key = entry.intentionType.toLowerCase();
        if (key) {
          intentionCounts[key] = (intentionCounts[key] ?? 0) + 1;
          totalIntentionEntries += 1;
        }
      }
    }

    const ticket = ticketByRequestId.get(row.id);
    const collectedRaw =
      ticket?.amount_received ?? row.counter_amount_received ?? null;
    if (collectedRaw !== null && Number.isFinite(Number(collectedRaw))) {
      const amount = Number(collectedRaw);
      totalAmountCollected += amount;
      if (amount > 0) {
        settledWithAmountCount += 1;
      }
    }
  }

  const totalRequests = periodRows.length;
  const completedCount = statusCounts.completed;
  const approvedCount = statusCounts.approved;
  const inProgressCount =
    statusCounts.pending + statusCounts.under_review + statusCounts.returned;
  const declinedOrExpiredCount =
    statusCounts.declined + statusCounts.expired + statusCounts.cancelled;

  const completionRatePercent =
    totalRequests > 0 ? Math.round((completedCount / totalRequests) * 100) : 0;

  // Compute last 6 months trend chronologically (oldest -> newest)
  const current = getManilaCurrentMonthKey();
  const [curYear, curMonth] = current.split("-").map(Number);
  const recentKeys: string[] = [];
  if (curYear && curMonth) {
    for (let i = 5; i >= 0; i -= 1) {
      const dt = new Date(Date.UTC(curYear, curMonth - 1 - i, 15, 12, 0, 0));
      recentKeys.push(
        `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}`
      );
    }
  }

  const trendMap = new Map<string, MonthlyTrendPoint>();
  for (const key of recentKeys) {
    trendMap.set(key, {
      monthKey: key,
      label: formatMonthKeyLabel(key, true),
      totalRequests: 0,
      certificateCount: 0,
      massIntentionCount: 0,
      completedCount: 0,
      amountCollected: 0,
    });
  }

  for (const row of allRows) {
    const key = getManilaMonthKeyFromTimestamp(row.created_at);
    const bucket = trendMap.get(key);
    if (!bucket) continue;

    bucket.totalRequests += 1;
    if (isCertificateServiceType(row.service_type)) {
      bucket.certificateCount += 1;
    } else {
      bucket.massIntentionCount += 1;
    }
    if (row.status === "completed") {
      bucket.completedCount += 1;
    }

    const ticket = ticketByRequestId.get(row.id);
    const collectedRaw =
      ticket?.amount_received ?? row.counter_amount_received ?? null;
    if (collectedRaw !== null) {
      const amt = Number(collectedRaw);
      if (Number.isFinite(amt)) {
        bucket.amountCollected += amt;
      }
    }
  }

  return {
    periodKey: selectedMonth,
    periodLabel: formatMonthKeyLabel(selectedMonth),
    totalRequests,
    certificateCount,
    massIntentionCount,
    totalIntentionEntries,
    completedCount,
    approvedCount,
    inProgressCount,
    declinedOrExpiredCount,
    completionRatePercent,
    totalAmountCollected,
    settledWithAmountCount,
    statusCounts,
    serviceTypeCounts,
    intentionCounts,
    trend: Array.from(trendMap.values()),
  };
}

/**
 * Neutralizes spreadsheet formula prefixes (`=`, `+`, `-`, `@`, tab, CR)
 * and safely quotes CSV values per RFC 4180.
 */
function sanitizeCsvCell(raw: string | number | null | undefined): string {
  if (raw === null || raw === undefined) return "";
  let text = String(raw).replace(/\r?\n/g, " ");
  if (/^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  const escaped = text.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function generateRequestsCsv(
  rows: ReportRequestRecord[],
  profileMap: Map<string, ReportProfileRecord>,
  ticketByRequestId: Map<string, ReportTicketRecord>
): string {
  const headers = [
    "Reference No",
    "Service Type",
    "Status",
    "Requester Name",
    "Requester Email",
    "Subject / Intention",
    "Submitted At (Manila)",
    "Mass Date",
    "Scheduled Claim Date",
    "Ticket Code",
    "Ticket Status",
    "Claimed At (Manila)",
    "Amount Received (PHP)",
  ];

  const lines = [headers.map(sanitizeCsvCell).join(",")];

  for (const row of rows) {
    const requester = row.user_id ? profileMap.get(row.user_id) : undefined;
    const isWalkIn = row.submission_channel === "walk_in";
    const requesterName = isWalkIn
      ? row.walk_in_full_name || "Walk-In Guest"
      : (requester?.full_name ?? "Parishioner");
    const requesterEmail = isWalkIn
      ? (row.walk_in_email ?? "")
      : (requester?.email ?? "");
    const ticket = ticketByRequestId.get(row.id);
    const claimedTimestamp =
      ticket?.scanned_at ?? row.counter_completed_at ?? null;
    const collectedRaw =
      ticket?.amount_received ?? row.counter_amount_received ?? null;

    const subject = isCertificateServiceType(row.service_type)
      ? readCertificateSubjectName(row.form_payload)
      : readMassIntentionEntries(row.form_payload, { massDate: row.mass_date })
          .map(
            (e) =>
              `${e.intentionType}: ${e.intentionNames}${
                e.massDate ? ` (${e.massDate})` : ""
              }`
          )
          .join(" | ") || "—";

    const line = [
      row.reference_no,
      formatServiceTypeLabel(row.service_type),
      row.status,
      requesterName,
      requesterEmail,
      subject,
      formatManilaTimestamp(row.created_at),
      row.mass_date ?? "",
      row.claim_date ?? "",
      ticket?.ticket_code ?? (isWalkIn ? "Walk-In Counter" : ""),
      ticket?.status ?? (isWalkIn && row.status === "completed" ? "counter_verified" : ""),
      claimedTimestamp ? formatManilaTimestamp(claimedTimestamp) : "",
      collectedRaw !== null && collectedRaw !== undefined
        ? Number(collectedRaw).toFixed(2)
        : "",
    ]
      .map(sanitizeCsvCell)
      .join(",");

    lines.push(line);
  }

  // UTF-8 BOM ensures Excel opens accented Filipino/Spanish names cleanly
  return `\uFEFF${lines.join("\r\n")}`;
}
