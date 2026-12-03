"use client";

import * as React from "react";
import { Clock, RotateCcw, Search, Ticket } from "lucide-react";
import { PaginationControls } from "@/components/pagination-controls";
import { ALL_PARISH_SERVICES } from "@/lib/constants/parish";
import { DEFAULT_PAGE_SIZE, paginateItems } from "@/lib/utils/pagination";
import {
  formatManilaTimestamp,
  formatRequestStatus,
  formatServiceTypeLabel,
  isCertificateServiceType,
  REQUEST_STATUS_BADGE,
  TICKET_STATUS_BADGE,
} from "@/lib/utils/requests-display";
import type { RequestStatus, ServiceType, TicketStatus } from "@/types/database";

export interface RequestHistoryItem {
  id: string;
  referenceNo: string;
  serviceType: ServiceType;
  status: RequestStatus;
  createdAt: string;
  claimDate: string | null;
  staffRemarks: string | null;
  ticketCode: string | null;
  ticketStatus: TicketStatus | null;
  scannedAt: string | null;
  summaryText: string;
  intentionCount: number;
}

type HistoryStatusFilter =
  | "all"
  | "completed"
  | "declined"
  | "expired"
  | "cancelled";

type HistoryServiceFilter =
  | "all"
  | "featured"
  | "other"
  | "certificates"
  | ServiceType;

const FEATURED_TYPES = new Set<ServiceType>(
  ALL_PARISH_SERVICES.filter((s) => s.tier === "featured").map(
    (s) => s.serviceType
  )
);

const OTHER_TYPES = new Set<ServiceType>(
  ALL_PARISH_SERVICES.filter((s) => s.tier === "other").map(
    (s) => s.serviceType
  )
);

function matchesServiceFilter(
  serviceType: ServiceType,
  filter: HistoryServiceFilter
): boolean {
  if (filter === "all") return true;
  if (filter === "featured") return FEATURED_TYPES.has(serviceType);
  if (filter === "other") return OTHER_TYPES.has(serviceType);
  if (filter === "certificates") return isCertificateServiceType(serviceType);
  return serviceType === filter;
}

/**
 * Filterable, searchable, 5-per-page paginated history list for `/ticket`.
 */
export function RequestHistoryList({
  items,
}: {
  items: RequestHistoryItem[];
}): React.ReactElement {
  const [statusFilter, setStatusFilter] =
    React.useState<HistoryStatusFilter>("all");
  const [serviceFilter, setServiceFilter] =
    React.useState<HistoryServiceFilter>("all");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [currentPage, setCurrentPage] = React.useState(1);

  const serviceAndSearchMatched = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (!matchesServiceFilter(item.serviceType, serviceFilter)) {
        return false;
      }
      if (!q) return true;

      const serviceLabel = formatServiceTypeLabel(item.serviceType).toLowerCase();
      return (
        item.referenceNo.toLowerCase().includes(q) ||
        (item.ticketCode ?? "").toLowerCase().includes(q) ||
        serviceLabel.includes(q) ||
        item.summaryText.toLowerCase().includes(q) ||
        (item.staffRemarks ?? "").toLowerCase().includes(q)
      );
    });
  }, [items, serviceFilter, searchQuery]);

  const statusCounts = React.useMemo<Record<HistoryStatusFilter, number>>(
    () => {
      const counts: Record<HistoryStatusFilter, number> = {
        all: serviceAndSearchMatched.length,
        completed: 0,
        declined: 0,
        expired: 0,
        cancelled: 0,
      };
      for (const item of serviceAndSearchMatched) {
        if (item.status === "completed") counts.completed += 1;
        else if (item.status === "declined") counts.declined += 1;
        else if (item.status === "expired") counts.expired += 1;
        else if (item.status === "cancelled") counts.cancelled += 1;
      }
      return counts;
    },
    [serviceAndSearchMatched]
  );

  const filteredItems = React.useMemo(() => {
    if (statusFilter === "all") return serviceAndSearchMatched;
    return serviceAndSearchMatched.filter((item) => item.status === statusFilter);
  }, [serviceAndSearchMatched, statusFilter]);

  const paginated = React.useMemo(
    () => paginateItems(filteredItems, currentPage, DEFAULT_PAGE_SIZE),
    [filteredItems, currentPage]
  );

  React.useEffect(() => {
    if (currentPage !== paginated.currentPage) {
      setCurrentPage(paginated.currentPage);
    }
  }, [currentPage, paginated.currentPage]);

  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground">
        No past or archived requests yet.
      </div>
    );
  }

  const hasActiveFilters =
    statusFilter !== "all" ||
    serviceFilter !== "all" ||
    searchQuery.trim().length > 0;

  const handleReset = () => {
    setStatusFilter("all");
    setServiceFilter("all");
    setSearchQuery("");
    setCurrentPage(1);
  };

  return (
    <div className="space-y-4">
      {/* Filter & Search Bar */}
      <div className="space-y-3 rounded-xl border border-border bg-card p-4 shadow-xs">
        <div
          className="flex flex-wrap gap-1.5"
          role="group"
          aria-label="Filter request history by status"
        >
          {(
            [
              { id: "all", label: `All (${statusCounts.all})` },
              { id: "completed", label: `Completed (${statusCounts.completed})` },
              { id: "declined", label: `Declined (${statusCounts.declined})` },
              { id: "expired", label: `Expired (${statusCounts.expired})` },
              { id: "cancelled", label: `Cancelled (${statusCounts.cancelled})` },
            ] as const
          ).map((tab) => {
            const active = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setStatusFilter(tab.id);
                  setCurrentPage(1);
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                  active
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "bg-muted text-muted-foreground hover:text-foreground"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="sm:w-56">
            <label htmlFor="history-service-filter" className="sr-only">
              Filter by service
            </label>
            <select
              id="history-service-filter"
              name="historyService"
              value={serviceFilter}
              onChange={(e) => {
                setServiceFilter(e.target.value as HistoryServiceFilter);
                setCurrentPage(1);
              }}
              className="h-9 w-full rounded-lg border border-input bg-background px-3 text-xs font-semibold text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <option value="all">All Services</option>
              <option value="featured">Big 3 Featured Services</option>
              <option value="other">Other Services</option>
              <option value="certificates">All Certificates</option>
              <optgroup label="Specific Service">
                {ALL_PARISH_SERVICES.map((svc) => (
                  <option key={svc.serviceType} value={svc.serviceType}>
                    {svc.shortLabel}
                  </option>
                ))}
              </optgroup>
            </select>
          </div>

          <search
            aria-label="Search request history"
            className="relative flex-1"
          >
            <label htmlFor="ticket-history-search" className="sr-only">
              Search reference number, ticket code, or subject
            </label>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              id="ticket-history-search"
              name="historySearch"
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search reference no., ticket code, or name..."
              className="h-9 w-full rounded-lg border border-input bg-background pl-8 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            />
          </search>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-semibold text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset Filters</span>
            </button>
          )}
        </div>
      </div>

      {/* Paginated History List */}
      {filteredItems.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-card p-8 text-center">
          <Ticket className="h-7 w-7 text-muted-foreground" aria-hidden="true" />
          <p className="text-sm font-semibold text-foreground">
            No matching history entries found
          </p>
          <p className="text-xs text-muted-foreground">
            Try clearing your search or switching to another status or service
            filter.
          </p>
          <button
            type="button"
            onClick={handleReset}
            className="mt-1 inline-flex h-8 items-center rounded-lg border border-border bg-background px-3 text-xs font-semibold text-foreground transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            View All History
          </button>
        </div>
      ) : (
        <>
          <div className="space-y-3" data-testid="ticket-history-items">
            {paginated.items.map((req) => (
              <div
                key={req.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4 text-sm shadow-xs"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-primary">
                      {req.referenceNo}
                    </span>
                    {req.ticketCode && req.ticketStatus && (
                      <span
                        className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold ${
                          TICKET_STATUS_BADGE[req.ticketStatus] ??
                          "bg-muted text-foreground"
                        }`}
                      >
                        {req.ticketCode}
                      </span>
                    )}
                  </div>
                  <p className="font-semibold text-foreground">
                    {formatServiceTypeLabel(req.serviceType)}
                    {req.intentionCount > 1
                      ? ` (${req.intentionCount} Intentions)`
                      : ""}
                  </p>
                  {req.summaryText && (
                    <p className="truncate text-xs text-muted-foreground">
                      {req.summaryText}
                    </p>
                  )}
                  <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>
                      {req.scannedAt
                        ? `Claimed ${formatManilaTimestamp(req.scannedAt)}`
                        : `Submitted ${formatManilaTimestamp(req.createdAt)}`}
                    </span>
                  </p>
                  {req.staffRemarks && (
                    <p className="text-xs text-muted-foreground">
                      <span className="font-semibold text-foreground">
                        Remarks:{" "}
                      </span>
                      {req.staffRemarks}
                    </p>
                  )}
                </div>

                <span
                  className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    REQUEST_STATUS_BADGE[req.status] ??
                    "bg-muted text-foreground"
                  }`}
                >
                  {formatRequestStatus(req.status)}
                </span>
              </div>
            ))}
          </div>

          <PaginationControls
            currentPage={paginated.currentPage}
            totalPages={paginated.totalPages}
            totalItems={paginated.totalItems}
            startIndex={paginated.startIndex}
            endIndex={paginated.endIndex}
            onPageChange={setCurrentPage}
            ariaLabel="Request history"
            itemLabel="past requests"
          />
        </>
      )}
    </div>
  );
}
