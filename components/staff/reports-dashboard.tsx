"use client";

import * as React from "react";
import {
  Banknote,
  BarChart3,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  Inbox,
  Printer,
} from "lucide-react";
import { PARISH_INFO } from "@/lib/constants/parish";
import {
  ALL_REPORT_SERVICE_TYPES,
  buildMonthlyReportSummary,
  buildRecentMonthOptions,
  normalizeReportServiceFilter,
  type ReportRequestRecord,
  type ReportServiceFilter,
  type ReportTicketRecord,
} from "@/lib/utils/reports";
import {
  formatIntentionTypeLabel,
  formatRequestStatus,
  formatServiceTypeLabel,
  isCertificateServiceType,
} from "@/lib/utils/requests-display";
import type { RequestStatus } from "@/types/database";

const PHP_FORMATTER = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  minimumFractionDigits: 2,
});

const ORDERED_STATUSES: RequestStatus[] = [
  "completed",
  "approved",
  "pending",
  "under_review",
  "returned",
  "declined",
  "expired",
  "cancelled",
];

const STATUS_BAR_COLOR: Record<RequestStatus, string> = {
  completed: "bg-success",
  approved: "bg-primary",
  pending: "bg-warning",
  under_review: "bg-info",
  returned: "bg-warning/75",
  declined: "bg-destructive",
  expired: "bg-muted-foreground/60",
  cancelled: "bg-muted-foreground/40",
};

interface ReportsDashboardProps {
  requests: ReportRequestRecord[];
  tickets: ReportTicketRecord[];
  initialMonth: string;
}

export function ReportsDashboard({
  requests,
  tickets,
  initialMonth,
}: ReportsDashboardProps): React.ReactElement {
  const [selectedMonth, setSelectedMonth] = React.useState<string>(initialMonth);
  const [serviceFilter, setServiceFilter] =
    React.useState<ReportServiceFilter>("all");

  const monthOptions = React.useMemo(
    () => buildRecentMonthOptions(requests, 6),
    [requests]
  );

  const ticketByRequestId = React.useMemo(
    () => new Map(tickets.map((t) => [t.request_id, t])),
    [tickets]
  );

  const serviceScopedRequests = React.useMemo(() => {
    if (serviceFilter === "all") return requests;
    if (serviceFilter === "certificates") {
      return requests.filter((r) => isCertificateServiceType(r.service_type));
    }
    return requests.filter((r) => r.service_type === serviceFilter);
  }, [requests, serviceFilter]);

  const summary = React.useMemo(
    () =>
      buildMonthlyReportSummary(
        serviceScopedRequests,
        ticketByRequestId,
        selectedMonth
      ),
    [serviceScopedRequests, ticketByRequestId, selectedMonth]
  );

  const maxStatusCount = Math.max(
    1,
    ...ORDERED_STATUSES.map((s) => summary.statusCounts[s] ?? 0)
  );
  const maxTrendTotal = Math.max(
    1,
    ...summary.trend.map((point) => point.totalRequests)
  );

  const certificateShare =
    summary.totalRequests > 0
      ? Math.round((summary.certificateCount / summary.totalRequests) * 100)
      : 0;
  const intentionShare =
    summary.totalRequests > 0 ? 100 - certificateShare : 0;
  const intentionDenominator = Math.max(
    summary.totalIntentionEntries,
    summary.massIntentionCount
  );

  const serviceScopeLabel =
    serviceFilter === "all"
      ? "All Parish Services"
      : serviceFilter === "certificates"
        ? "All Certificate Requests"
        : formatServiceTypeLabel(serviceFilter);

  const generatedAtManila = React.useMemo(
    () =>
      new Date().toLocaleDateString("en-PH", {
        timeZone: "Asia/Manila",
        year: "numeric",
        month: "long",
        day: "numeric",
      }),
    []
  );

  const exportHref = `/api/staff/reports/export?month=${encodeURIComponent(
    selectedMonth
  )}&service=${encodeURIComponent(serviceFilter)}`;

  return (
    <div className="printable-report space-y-6">
      {/* Formal Print Masthead */}
      <header className="hidden border-b-2 border-foreground pb-3 print:block">
        <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
          {PARISH_INFO.systemName} · {PARISH_INFO.name}
        </p>
        <h1 className="font-display text-2xl font-bold text-foreground">
          Monthly Parish Activity Summary
        </h1>
        <p className="mt-1 text-xs text-muted-foreground">
          Reporting Period: <strong className="text-foreground">{summary.periodLabel}</strong>{" "}
          · Service Scope: <strong className="text-foreground">{serviceScopeLabel}</strong>{" "}
          · Printed: {generatedAtManila}
        </p>
      </header>

      {/* Toolbar: Month + Service Filter + Actions */}
      <div className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4 sm:flex-row sm:items-end sm:justify-between print:hidden">
        <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">
          <div className="space-y-1">
            <label
              htmlFor="report-month-select"
              className="block text-xs font-semibold text-foreground"
            >
              Reporting Period
            </label>
            <select
              id="report-month-select"
              name="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="all">All Recorded Months</option>
              {monthOptions.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="report-service-select"
              className="block text-xs font-semibold text-foreground"
            >
              Service Scope
            </label>
            <select
              id="report-service-select"
              name="serviceType"
              value={serviceFilter}
              onChange={(e) =>
                setServiceFilter(normalizeReportServiceFilter(e.target.value))
              }
              className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="all">All Parish Services</option>
              <option value="certificates">All Certificate Requests</option>
              {ALL_REPORT_SERVICE_TYPES.map((st) => (
                <option key={st} value={st}>
                  {formatServiceTypeLabel(st)}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-background px-3.5 text-xs font-semibold text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Printer className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            <span>Print Summary</span>
          </button>

          <a
            href={exportHref}
            download
            className="pk-press inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Download CSV Report</span>
          </a>
        </div>
      </div>

      {/* Period Summary KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 print:grid-cols-4">
        <div className="report-kpi-card rounded-lg border border-border bg-card p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-muted-foreground">
              Total Requests
            </span>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Inbox className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-3 font-mono text-3xl font-bold tracking-tight tabular-nums text-foreground">
            {summary.totalRequests}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {summary.periodLabel}
          </p>
        </div>

        <div className="report-kpi-card rounded-lg border border-border bg-card p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-muted-foreground">
              Completed Claims
            </span>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-success/15 text-success">
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-3 font-mono text-3xl font-bold tracking-tight tabular-nums text-foreground">
            {summary.completedCount}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {summary.completionRatePercent}% completion rate ({summary.approvedCount}{" "}
            awaiting claim)
          </p>
        </div>

        <div className="report-kpi-card rounded-lg border border-border bg-card p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-muted-foreground">
              In Review / Returned
            </span>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-warning/15 text-warning">
              <Clock className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-3 font-mono text-3xl font-bold tracking-tight tabular-nums text-foreground">
            {summary.inProgressCount}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {summary.declinedOrExpiredCount} declined, expired, or cancelled
          </p>
        </div>

        <div className="report-kpi-card rounded-lg border border-border bg-card p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-muted-foreground">
              Fees / Stipends Recorded
            </span>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-gold/25 text-foreground">
              <Banknote className="h-4 w-4 text-primary" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-3 font-mono text-2xl font-bold tracking-tight tabular-nums text-foreground">
            {PHP_FORMATTER.format(summary.totalAmountCollected)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Across {summary.settledWithAmountCount} settled ticket
            {summary.settledWithAmountCount === 1 ? "" : "s"} (recorded at claim
            desk)
          </p>
        </div>
      </div>

      {/* Breakdown Grid: Status Lifecycle + Service & Intention Mix */}
      <div className="grid gap-5 lg:grid-cols-2">
        {/* Status Lifecycle Breakdown */}
        <section className="rounded-lg border border-border bg-card p-5 sm:p-6">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-primary" aria-hidden="true" />
            <h2 className="text-base font-bold text-foreground">
              Status Breakdown
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Distribution of requests in {summary.periodLabel}
          </p>

          <div className="mt-4 space-y-3">
            {ORDERED_STATUSES.map((status) => {
              const count = summary.statusCounts[status] ?? 0;
              const widthPercent =
                count > 0 ? Math.max(4, Math.round((count / maxStatusCount) * 100)) : 0;

              return (
                <div key={status} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-foreground">
                      {formatRequestStatus(status)}
                    </span>
                    <span className="font-semibold text-muted-foreground">
                      {count}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className={`h-full rounded-full transition-all ${STATUS_BAR_COLOR[status]}`}
                      style={{ width: `${widthPercent}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Service Mix & Mass Intention Types */}
        <section className="space-y-5 rounded-lg border border-border bg-card p-5 sm:p-6">
          <div>
            <div className="flex items-center gap-2">
              <FileSpreadsheet
                className="h-4 w-4 text-primary"
                aria-hidden="true"
              />
              <h2 className="text-base font-bold text-foreground">
                Service Mix &amp; Mass Intention Types
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Share of Parish Certificate vs. Mass Intention filings
            </p>
          </div>

          <div className="space-y-3 rounded-xl border border-border bg-muted/30 p-4">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span className="text-foreground">
                Parish Certificates: {summary.certificateCount} (
                {certificateShare}%)
              </span>
              <span className="text-foreground">
                Mass Intentions: {summary.massIntentionCount} ({intentionShare}
                %)
              </span>
            </div>

            <div className="flex h-3 w-full overflow-hidden rounded-full bg-muted">
              {summary.totalRequests > 0 && (
                <>
                  <div
                    className="h-full bg-primary"
                    style={{ width: `${certificateShare}%` }}
                    title={`Parish Certificates: ${summary.certificateCount}`}
                  />
                  <div
                    className="h-full bg-gold"
                    style={{ width: `${intentionShare}%` }}
                    title={`Mass Intentions: ${summary.massIntentionCount}`}
                  />
                </>
              )}
            </div>

            {summary.certificateCount > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {ALL_REPORT_SERVICE_TYPES.filter(
                  (st) =>
                    isCertificateServiceType(st) &&
                    (summary.serviceTypeCounts[st] ?? 0) > 0
                ).map((st) => (
                  <span
                    key={st}
                    className="rounded-md border border-border bg-card px-2 py-0.5 text-xs font-medium text-foreground"
                  >
                    {formatServiceTypeLabel(st)}:{" "}
                    <strong>{summary.serviceTypeCounts[st]}</strong>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Mass Intention Categories
            </h3>
            {(
              [
                "thanksgiving",
                "healing",
                "departed_souls",
                "special_intention",
              ] as const
            ).map(
              (typeKey) => {
                const val = summary.intentionCounts[typeKey] ?? 0;
                const pct =
                  intentionDenominator > 0
                    ? Math.round((val / intentionDenominator) * 100)
                    : 0;
                return (
                  <div key={typeKey} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-foreground">
                        {formatIntentionTypeLabel(typeKey)}
                      </span>
                      <span className="text-muted-foreground">
                        {val} ({pct}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary/80"
                        style={{ width: `${val > 0 ? Math.max(4, pct) : 0}%` }}
                      />
                    </div>
                  </div>
                );
              }
            )}
          </div>
        </section>
      </div>

      {/* 6-Month Parish Activity Trend */}
      <section className="overflow-hidden rounded-lg border border-border bg-card">
        <div className="border-b border-border px-5 py-4">
          <h2
            id="trend-table-heading"
            className="text-base font-bold text-foreground"
          >
            6-Month Parish Activity Trend
          </h2>
          <p className="text-xs text-muted-foreground">
            Monthly volume comparison (Philippine Standard Time)
          </p>
        </div>

        <div
          tabIndex={0}
          role="region"
          aria-labelledby="trend-table-heading"
          className="responsive-table-wrapper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <table className="responsive-table sm:min-w-[600px] text-sm">
            <caption className="sr-only">
              6-Month Parish Activity Trend (Philippine Standard Time)
            </caption>
            <thead>
              <tr className="border-b border-border bg-muted text-xs font-semibold text-muted-foreground">
                <th scope="col" className="px-5 py-3">
                  Month
                </th>
                <th scope="col" className="px-4 py-3">
                  Certificates
                </th>
                <th scope="col" className="px-4 py-3">
                  Mass Intention
                </th>
                <th scope="col" className="px-4 py-3">
                  Completed
                </th>
                <th scope="col" className="px-4 py-3">
                  Fees Recorded
                </th>
                <th scope="col" className="px-5 py-3">
                  Total Requests
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {summary.trend.map((point) => {
                const barWidth =
                  point.totalRequests > 0
                    ? Math.max(
                        6,
                        Math.round((point.totalRequests / maxTrendTotal) * 100)
                      )
                    : 0;
                return (
                  <tr
                    key={point.monthKey}
                    className={
                      point.monthKey === selectedMonth ? "bg-accent/35" : ""
                    }
                  >
                    <th
                      scope="row"
                      className="px-5 py-3 font-semibold text-foreground"
                    >
                      {point.label}
                    </th>
                    <td
                      data-label="Certificates"
                      className="px-4 py-3 tabular-nums text-muted-foreground"
                    >
                      {point.certificateCount}
                    </td>
                    <td
                      data-label="Mass Intention"
                      className="px-4 py-3 tabular-nums text-muted-foreground"
                    >
                      {point.massIntentionCount}
                    </td>
                    <td
                      data-label="Completed"
                      className="px-4 py-3 font-medium tabular-nums text-success"
                    >
                      {point.completedCount}
                    </td>
                    <td
                      data-label="Fees Recorded"
                      className="px-4 py-3 tabular-nums text-muted-foreground"
                    >
                      {PHP_FORMATTER.format(point.amountCollected)}
                    </td>
                    <td data-label="Total Requests" className="px-5 py-3">
                      <div className="flex min-w-[140px] flex-1 items-center justify-end gap-3 sm:min-w-0 sm:justify-start">
                        <span className="font-bold tabular-nums text-foreground sm:w-8">
                          {point.totalRequests}
                        </span>
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                          <div
                            className="h-full rounded-full bg-primary"
                            style={{ width: `${barWidth}%` }}
                          />
                        </div>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
