"use client";

import * as React from "react";
import Link from "next/link";
import { CheckCircle2, RotateCcw, ScanQrCode, Search } from "lucide-react";
import { PaginationControls } from "@/components/pagination-controls";
import { ALL_PARISH_SERVICES } from "@/lib/constants/parish";
import {
  DEFAULT_PAGE_SIZE,
  formatMonthKeyLabel,
  paginateItems,
} from "@/lib/utils/pagination";
import {
  formatManilaTimestamp,
  formatServiceTypeLabel,
  isCertificateServiceType,
} from "@/lib/utils/requests-display";
import type { ServiceType } from "@/types/database";

export interface ClaimedTicketHistoryItem {
  id: string;
  ticketCode: string;
  requestId: string | null;
  referenceNo: string | null;
  serviceType: ServiceType | null;
  claimantName: string;
  scannedAt: string | null;
  monthKey: string | null;
  amountReceived: number | null;
}

type ClaimedServiceFilter = "all" | "certificates" | ServiceType;

/**
 * Filterable (Month + Service + Search), 5-per-page paginated history of
 * claimed tickets on `/staff/scanner`.
 */
export function ClaimedTicketsHistory({
  items,
}: {
  items: ClaimedTicketHistoryItem[];
}): React.ReactElement {
  const [monthFilter, setMonthFilter] = React.useState<string>("all");
  const [serviceFilter, setServiceFilter] =
    React.useState<ClaimedServiceFilter>("all");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [currentPage, setCurrentPage] = React.useState(1);

  const monthOptions = React.useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of items) {
      if (item.monthKey) {
        counts.set(item.monthKey, (counts.get(item.monthKey) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([key, count]) => ({
        key,
        label: formatMonthKeyLabel(key),
        count,
      }));
  }, [items]);

  const filteredItems = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (monthFilter !== "all" && item.monthKey !== monthFilter) {
        return false;
      }

      if (serviceFilter === "certificates") {
        if (!item.serviceType || !isCertificateServiceType(item.serviceType)) {
          return false;
        }
      } else if (
        serviceFilter !== "all" &&
        item.serviceType !== serviceFilter
      ) {
        return false;
      }

      if (!q) return true;
      const serviceLabel = item.serviceType
        ? formatServiceTypeLabel(item.serviceType).toLowerCase()
        : "";
      return (
        item.ticketCode.toLowerCase().includes(q) ||
        (item.referenceNo ?? "").toLowerCase().includes(q) ||
        item.claimantName.toLowerCase().includes(q) ||
        serviceLabel.includes(q)
      );
    });
  }, [items, monthFilter, serviceFilter, searchQuery]);

  const filteredAmountTotal = React.useMemo(() => {
    let total = 0;
    for (const item of filteredItems) {
      if (typeof item.amountReceived === "number") {
        total += item.amountReceived;
      }
    }
    return total;
  }, [filteredItems]);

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
      <div className="rounded-2xl border border-dashed border-border bg-card p-8 text-center text-xs text-muted-foreground">
        No tickets have been claimed yet. Scanned claims will appear here.
      </div>
    );
  }

  const hasActiveFilters =
    monthFilter !== "all" ||
    serviceFilter !== "all" ||
    searchQuery.trim().length > 0;

  const handleReset = () => {
    setMonthFilter("all");
    setServiceFilter("all");
    setSearchQuery("");
    setCurrentPage(1);
  };

  return (
    <div className="space-y-4">
      {/* Filter & Month Bar */}
      <div className="space-y-3 rounded-2xl border border-border bg-card p-4 shadow-xs">
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
          <div className="sm:w-52">
            <label htmlFor="claimed-month-filter" className="sr-only">
              Filter claimed tickets by month
            </label>
            <select
              id="claimed-month-filter"
              name="claimedMonth"
              value={monthFilter}
              onChange={(e) => {
                setMonthFilter(e.target.value);
                setCurrentPage(1);
              }}
              className="h-9 w-full rounded-lg border border-input bg-background px-3 text-xs font-semibold text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <option value="all">All Months ({items.length})</option>
              {monthOptions.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.label} ({opt.count})
                </option>
              ))}
            </select>
          </div>

          <div className="sm:w-52">
            <label htmlFor="claimed-service-filter" className="sr-only">
              Filter claimed tickets by service
            </label>
            <select
              id="claimed-service-filter"
              name="claimedService"
              value={serviceFilter}
              onChange={(e) => {
                setServiceFilter(e.target.value as ClaimedServiceFilter);
                setCurrentPage(1);
              }}
              className="h-9 w-full rounded-lg border border-input bg-background px-3 text-xs font-semibold text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <option value="all">All Services</option>
              <option value="certificates">All Certificates</option>
              {ALL_PARISH_SERVICES.map((svc) => (
                <option key={svc.serviceType} value={svc.serviceType}>
                  {svc.shortLabel}
                </option>
              ))}
            </select>
          </div>

          <search
            aria-label="Search claimed tickets"
            className="relative flex-1"
          >
            <label htmlFor="claimed-tickets-search" className="sr-only">
              Search ticket code, reference number, or claimant name
            </label>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              id="claimed-tickets-search"
              name="claimedSearch"
              type="search"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search ticket code, PK- reference, or claimant..."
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

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span className="tabular-nums">
            Matching claimed tickets:{" "}
            <strong className="text-foreground">{filteredItems.length}</strong>
          </span>
          {filteredAmountTotal > 0 && (
            <span className="tabular-nums">
              Recorded collections in selection:{" "}
              <strong className="text-success">
                PHP {filteredAmountTotal.toFixed(2)}
              </strong>
            </span>
          )}
        </div>
      </div>

      {/* Paginated Claimed Ticket Rows */}
      {filteredItems.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-border bg-card p-8 text-center">
          <ScanQrCode
            className="h-7 w-7 text-muted-foreground"
            aria-hidden="true"
          />
          <p className="text-sm font-semibold text-foreground">
            No matching claimed tickets found
          </p>
          <p className="text-xs text-muted-foreground">
            Try switching to another month, selecting All Services, or clearing
            your search term.
          </p>
          <button
            type="button"
            onClick={handleReset}
            className="mt-1 inline-flex h-8 items-center rounded-lg border border-border bg-background px-3 text-xs font-semibold text-foreground transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            View All Claimed Tickets
          </button>
        </div>
      ) : (
        <>
          <div
            className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card shadow-xs"
            data-testid="claimed-tickets-items"
          >
            {paginated.items.map((ticket) => (
              <div
                key={ticket.id}
                className="flex flex-col justify-between gap-2 p-4 text-xs sm:flex-row sm:items-center"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <CheckCircle2
                      className="h-3.5 w-3.5 text-success"
                      aria-hidden="true"
                    />
                    <span className="font-mono font-bold text-primary">
                      {ticket.ticketCode}
                    </span>
                    {ticket.requestId && ticket.referenceNo && (
                      <Link
                        href={`/staff/requests/${ticket.requestId}`}
                        className="font-mono text-muted-foreground hover:text-primary hover:underline"
                      >
                        {ticket.referenceNo}
                      </Link>
                    )}
                    {ticket.serviceType && (
                      <span className="rounded-md bg-muted px-2 py-0.5 text-[11px] font-medium text-foreground">
                        {formatServiceTypeLabel(ticket.serviceType)}
                      </span>
                    )}
                  </div>
                  <p className="text-muted-foreground">
                    Claimed by{" "}
                    <span className="font-medium text-foreground">
                      {ticket.claimantName}
                    </span>{" "}
                    on {formatManilaTimestamp(ticket.scannedAt)}
                  </p>
                </div>

                {typeof ticket.amountReceived === "number" && (
                  <span className="self-start shrink-0 rounded-md bg-success/15 px-2.5 py-1 font-semibold text-success sm:self-center tabular-nums">
                    PHP {ticket.amountReceived.toFixed(2)}
                  </span>
                )}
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
            ariaLabel="Claimed tickets"
            itemLabel="claimed tickets"
          />
        </>
      )}
    </div>
  );
}
