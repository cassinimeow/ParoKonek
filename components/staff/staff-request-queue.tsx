"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CalendarDays,
  Inbox,
  Mail,
  Phone,
  User,
} from "lucide-react";
import {
  QueueFilters,
  type QueueStatusFilter,
} from "@/components/staff/queue-filters";
import { PaginationControls } from "@/components/pagination-controls";
import { DEFAULT_PAGE_SIZE, paginateItems } from "@/lib/utils/pagination";
import {
  format24hTimeTo12h,
  formatIntentionTypeLabel,
  formatManilaTimestamp,
  formatQueueStatus,
  formatRequestStatus,
  formatServiceTypeLabel,
  isCertificateServiceType,
  QUEUE_STATUS_BADGE,
  REQUEST_STATUS_BADGE,
} from "@/lib/utils/requests-display";
import { formatReadableDate } from "@/lib/utils/scheduling";
import type {
  QueueStatus,
  RequestStatus,
  ServiceType,
  SubmissionChannel,
} from "@/types/database";

export interface StaffQueueItem {
  id: string;
  referenceNo: string;
  serviceType: ServiceType;
  status: RequestStatus;
  submissionChannel?: SubmissionChannel;
  queueNumber?: string | null;
  queueStatus?: QueueStatus | null;
  massDate: string | null;
  claimDate: string | null;
  staffRemarks: string | null;
  createdAt: string;
  requesterName: string;
  requesterEmail: string | null;
  requesterContact: string | null;
  subjectName: string;
  allSubjectNames?: string;
  certificateCount?: number;
  purpose: string;
  intentionType: string;
  intentionNames: string;
  intentionCount: number;
  massTime: string | null;
  massLabel: string | null;
}

interface StaffRequestQueueProps {
  items: StaffQueueItem[];
  initialStatus: QueueStatusFilter;
  initialService: string;
  initialSearch: string;
  initialPage?: number;
  isTruncated?: boolean;
}

function matchesStatusTab(
  status: RequestStatus,
  tab: QueueStatusFilter
): boolean {
  if (tab === "all") return true;
  if (tab === "needs_action") {
    return status === "pending" || status === "under_review";
  }
  return status === tab;
}

function buildQueueUrl(
  status: string,
  service: string,
  search: string,
  page: number
): string {
  const params = new URLSearchParams();
  if (status && status !== "needs_action") params.set("status", status);
  if (service && service !== "all") params.set("service", service);
  if (search.trim()) params.set("q", search.trim());
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return query ? `/staff/requests?${query}` : "/staff/requests";
}

export function StaffRequestQueue({
  items,
  initialStatus,
  initialService,
  initialSearch,
  initialPage = 1,
  isTruncated = false,
}: StaffRequestQueueProps): React.ReactElement {
  const router = useRouter();
  const [isRefreshing, startRefreshTransition] = React.useTransition();

  const [statusFilter, setStatusFilter] =
    React.useState<QueueStatusFilter>(initialStatus);
  const [serviceFilter, setServiceFilter] = React.useState(initialService);
  const [searchQuery, setSearchQuery] = React.useState(initialSearch);
  const [currentPage, setCurrentPage] = React.useState(initialPage);

  // Sync URL query params when coming back from a request detail page
  React.useEffect(() => {
    setStatusFilter(initialStatus);
  }, [initialStatus]);

  React.useEffect(() => {
    setServiceFilter(initialService);
  }, [initialService]);

  React.useEffect(() => {
    setSearchQuery(initialSearch);
  }, [initialSearch]);

  React.useEffect(() => {
    setCurrentPage(initialPage);
  }, [initialPage]);

  const replaceUrlShallow = React.useCallback(
    (nextStatus: string, nextService: string, nextSearch: string, nextPage: number) => {
      if (typeof window === "undefined") return;
      if (window.location.pathname !== "/staff/requests") return;
      const nextUrl = buildQueueUrl(nextStatus, nextService, nextSearch, nextPage);
      window.history.replaceState(null, "", nextUrl);
    },
    []
  );

  // Debounce URL updates while typing so live search never floods history API
  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      replaceUrlShallow(statusFilter, serviceFilter, searchQuery, currentPage);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [statusFilter, serviceFilter, searchQuery, currentPage, replaceUrlShallow]);

  // Filter first by service type + search so tab counters accurately reflect matches
  const baseMatchedItems = React.useMemo(() => {
    const searchLower = searchQuery.trim().toLowerCase();

    return items.filter((item) => {
      if (serviceFilter === "certificates") {
        if (!isCertificateServiceType(item.serviceType)) return false;
      } else if (
        serviceFilter !== "all" &&
        item.serviceType !== serviceFilter
      ) {
        return false;
      }

      if (!searchLower) {
        return true;
      }

      const payloadTarget = isCertificateServiceType(item.serviceType)
        ? item.allSubjectNames || item.subjectName
        : item.intentionNames;

      return (
        item.referenceNo.toLowerCase().includes(searchLower) ||
        (item.queueNumber ?? "").toLowerCase().includes(searchLower) ||
        item.requesterName.toLowerCase().includes(searchLower) ||
        (item.requesterEmail ?? "").toLowerCase().includes(searchLower) ||
        payloadTarget.toLowerCase().includes(searchLower)
      );
    });
  }, [items, serviceFilter, searchQuery]);

  const statusCounts = React.useMemo<Record<QueueStatusFilter, number>>(() => {
    const counts: Record<QueueStatusFilter, number> = {
      needs_action: 0,
      pending: 0,
      under_review: 0,
      returned: 0,
      approved: 0,
      declined: 0,
      completed: 0,
      all: baseMatchedItems.length,
    };

    for (const item of baseMatchedItems) {
      if (item.status === "pending") {
        counts.pending += 1;
        counts.needs_action += 1;
      } else if (item.status === "under_review") {
        counts.under_review += 1;
        counts.needs_action += 1;
      } else if (item.status === "returned") {
        counts.returned += 1;
      } else if (item.status === "approved") {
        counts.approved += 1;
      } else if (item.status === "declined") {
        counts.declined += 1;
      } else if (item.status === "completed") {
        counts.completed += 1;
      }
    }

    return counts;
  }, [baseMatchedItems]);

  const filteredRows = React.useMemo(() => {
    return baseMatchedItems.filter((item) =>
      matchesStatusTab(item.status, statusFilter)
    );
  }, [baseMatchedItems, statusFilter]);

  const paginated = React.useMemo(
    () => paginateItems(filteredRows, currentPage, DEFAULT_PAGE_SIZE),
    [filteredRows, currentPage]
  );

  React.useEffect(() => {
    if (currentPage !== paginated.currentPage) {
      setCurrentPage(paginated.currentPage);
    }
  }, [currentPage, paginated.currentPage]);

  const handleStatusChange = (nextStatus: QueueStatusFilter) => {
    setStatusFilter(nextStatus);
    setCurrentPage(1);
    replaceUrlShallow(nextStatus, serviceFilter, searchQuery, 1);
  };

  const handleServiceChange = (nextService: string) => {
    setServiceFilter(nextService);
    setCurrentPage(1);
    replaceUrlShallow(statusFilter, nextService, searchQuery, 1);
  };

  const handleSearchChange = (nextSearch: string) => {
    setSearchQuery(nextSearch);
    setCurrentPage(1);
  };

  const handleSearchSubmit = () => {
    setCurrentPage(1);
    replaceUrlShallow(statusFilter, serviceFilter, searchQuery, 1);
  };

  const handlePageChange = (nextPage: number) => {
    setCurrentPage(nextPage);
    replaceUrlShallow(statusFilter, serviceFilter, searchQuery, nextPage);
  };

  const handleResetFilters = () => {
    setStatusFilter("all");
    setServiceFilter("all");
    setSearchQuery("");
    setCurrentPage(1);
    replaceUrlShallow("all", "all", "", 1);
  };

  const handleRefresh = () => {
    startRefreshTransition(() => {
      router.refresh();
    });
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold tracking-wider text-primary uppercase">
            Staff Verification &amp; Scheduling
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Service Request Review Queue
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Filter requests by status or service, inspect uploaded documents, and
            issue approvals with scheduled claim dates.
          </p>
        </div>

        <div className="text-xs text-muted-foreground">
          Showing{" "}
          <span className="font-semibold text-foreground tabular-nums">
            {filteredRows.length === 0
              ? 0
              : `${paginated.startIndex}–${paginated.endIndex} of ${filteredRows.length}`}
          </span>{" "}
          {filteredRows.length === 1 ? "request" : "requests"} (newest first)
          {isTruncated ? " · capped at latest 500" : ""}
        </div>
      </header>

      {/* Filter & Search Bar */}
      <QueueFilters
        currentStatus={statusFilter}
        currentService={serviceFilter}
        searchQuery={searchQuery}
        statusCounts={statusCounts}
        isRefreshing={isRefreshing}
        onStatusChange={handleStatusChange}
        onServiceChange={handleServiceChange}
        onSearchChange={handleSearchChange}
        onSearchSubmit={handleSearchSubmit}
        onRefresh={handleRefresh}
      />

      {/* Request List */}
      {filteredRows.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border bg-card p-12 text-center">
          <Inbox className="h-9 w-9 text-muted-foreground" aria-hidden="true" />
          <h2 className="mt-3 text-base font-semibold text-foreground">
            No matching requests found
          </h2>
          <p className="mt-1 max-w-md text-sm text-muted-foreground">
            {searchQuery.trim() ||
            serviceFilter !== "all" ||
            statusFilter !== "all"
              ? "Try clearing your search term or switching to another status tab."
              : "No service requests have been submitted yet."}
          </p>
          {(searchQuery.trim() ||
            serviceFilter !== "all" ||
            statusFilter !== "all") && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="mt-4 inline-flex h-9 items-center rounded-lg border border-border bg-background px-4 text-xs font-semibold text-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              View All Requests
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="space-y-3" data-testid="staff-queue-items">
            {paginated.items.map((req) => (
            <article
              key={req.id}
              className="flex flex-col justify-between gap-4 rounded-lg border border-border bg-card p-5 transition-colors hover:border-primary/40 sm:flex-row sm:items-center"
            >
              <div className="min-w-0 space-y-2">
                {/* Top Badges */}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-sm font-bold text-primary">
                    {req.referenceNo}
                  </span>
                  {req.submissionChannel === "walk_in" && req.queueNumber && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-secondary px-2 py-0.5 font-mono text-xs font-bold text-secondary-foreground">
                      Walk-In · {req.queueNumber}
                    </span>
                  )}
                  {req.submissionChannel === "walk_in" && req.queueStatus && (
                    <span
                      className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold ${QUEUE_STATUS_BADGE[req.queueStatus]}`}
                    >
                      {formatQueueStatus(req.queueStatus)}
                    </span>
                  )}
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${REQUEST_STATUS_BADGE[req.status]}`}
                  >
                    {formatRequestStatus(req.status)}
                  </span>
                  <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-foreground">
                    {formatServiceTypeLabel(req.serviceType)}
                  </span>
                  {req.claimDate && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-success/15 px-2 py-0.5 text-xs font-semibold text-success">
                      <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                      Claim: {formatReadableDate(req.claimDate)}
                    </span>
                  )}
                </div>

                {/* Service Summary */}
                {isCertificateServiceType(req.serviceType) ? (
                  <p className="text-sm text-foreground">
                    <span className="text-muted-foreground">
                      {req.serviceType === "baptismal_cert"
                        ? "Baptized Person: "
                        : "Subject: "}
                    </span>
                    <span className="font-semibold">{req.subjectName}</span>
                    <span className="text-muted-foreground"> · Purpose: </span>
                    <span>{req.purpose}</span>
                  </p>
                ) : (
                  <p className="text-sm text-foreground">
                    <span className="font-semibold">
                      {req.intentionCount > 1
                        ? `${req.intentionCount} Mass Intentions`
                        : formatIntentionTypeLabel(req.intentionType)}
                    </span>
                    <span className="text-muted-foreground">
                      {req.intentionCount > 1
                        ? " · First Mass Date: "
                        : " · Mass Date: "}
                    </span>
                    <span className="font-medium">
                      {req.massDate ? formatReadableDate(req.massDate) : "TBD"}
                    </span>
                    {req.massTime && req.massLabel && (
                      <span className="text-muted-foreground">
                        {" "}
                        ({format24hTimeTo12h(req.massTime)} · {req.massLabel})
                      </span>
                    )}
                  </p>
                )}

                {/* Requester & Timestamps */}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                  <span className="inline-flex items-center gap-1 text-foreground">
                    <User
                      className="h-3.5 w-3.5 text-muted-foreground"
                      aria-hidden="true"
                    />
                    {req.requesterName}
                  </span>
                  {req.requesterEmail && (
                    <span className="inline-flex items-center gap-1">
                      <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                      {req.requesterEmail}
                    </span>
                  )}
                  {req.requesterContact && (
                    <span className="inline-flex items-center gap-1">
                      <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                      {req.requesterContact}
                    </span>
                  )}
                  <span>Submitted {formatManilaTimestamp(req.createdAt)}</span>
                </div>

                {req.staffRemarks && (
                  <p className="rounded-lg bg-muted/60 px-3 py-1.5 text-xs text-muted-foreground">
                    <span className="font-semibold text-foreground">
                      Latest Staff Remarks:{" "}
                    </span>
                    {req.staffRemarks}
                  </p>
                )}
              </div>

              <div className="shrink-0">
                <Link
                  href={`/staff/requests/${req.id}`}
                  className="pk-press inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 sm:w-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span>
                    {req.status === "pending" || req.status === "under_review"
                      ? "Review Request"
                      : "View Details"}
                  </span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>
            </article>
            ))}
          </div>

          <PaginationControls
            currentPage={paginated.currentPage}
            totalPages={paginated.totalPages}
            totalItems={paginated.totalItems}
            startIndex={paginated.startIndex}
            endIndex={paginated.endIndex}
            onPageChange={handlePageChange}
            ariaLabel="Review queue"
            itemLabel="requests"
          />
        </div>
      )}
    </div>
  );
}
