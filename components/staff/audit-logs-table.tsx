"use client";

import * as React from "react";
import Link from "next/link";
import { History, RotateCcw, Search, ShieldCheck } from "lucide-react";
import { PaginationControls } from "@/components/pagination-controls";
import { DEFAULT_PAGE_SIZE, paginateItems } from "@/lib/utils/pagination";
import {
  formatManilaTimestamp,
  formatRequestStatus,
  formatServiceTypeLabel,
} from "@/lib/utils/requests-display";
import { formatReadableDate } from "@/lib/utils/scheduling";
import type { ServiceType } from "@/types/database";

export interface AuditLogEntry {
  id: string;
  createdAt: string;
  action: string;
  entity: string;
  entityId: string;
  actorName: string | null;
  actorEmail: string | null;
  actorRole: string | null;
  targetRequestId: string | null;
  targetReferenceNo: string | null;
  targetServiceType: ServiceType | null;
  oldStatus: string | null;
  newStatus: string | null;
  claimDate: string | null;
  remarks: string | null;
  metadataSearchText: string;
}

interface AuditLogsTableProps {
  entries: AuditLogEntry[];
  initialAction: string;
  initialSearch: string;
  initialPage?: number;
  isTruncated?: boolean;
}

function buildAuditLogsUrl(action: string, search: string, page: number): string {
  const params = new URLSearchParams();
  if (action && action !== "all") params.set("action", action);
  if (search.trim()) params.set("q", search.trim());
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return query ? `/staff/audit-logs?${query}` : "/staff/audit-logs";
}

/**
 * Filterable, searchable, 5-per-page paginated Parish Audit Logs table for
 * Parish Administrators (`/staff/audit-logs`).
 */
export function AuditLogsTable({
  entries,
  initialAction,
  initialSearch,
  initialPage = 1,
  isTruncated = false,
}: AuditLogsTableProps): React.ReactElement {
  const [actionFilter, setActionFilter] = React.useState(initialAction || "all");
  const [searchQuery, setSearchQuery] = React.useState(initialSearch);
  const [currentPage, setCurrentPage] = React.useState(initialPage);

  React.useEffect(() => {
    setActionFilter(initialAction || "all");
  }, [initialAction]);

  React.useEffect(() => {
    setSearchQuery(initialSearch);
  }, [initialSearch]);

  React.useEffect(() => {
    setCurrentPage(initialPage);
  }, [initialPage]);

  const replaceUrlShallow = React.useCallback(
    (nextAction: string, nextSearch: string, nextPage: number) => {
      if (typeof window === "undefined") return;
      if (window.location.pathname !== "/staff/audit-logs") return;
      const nextUrl = buildAuditLogsUrl(nextAction, nextSearch, nextPage);
      window.history.replaceState(null, "", nextUrl);
    },
    []
  );

  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      replaceUrlShallow(actionFilter, searchQuery, currentPage);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [actionFilter, searchQuery, currentPage, replaceUrlShallow]);

  const distinctActions = React.useMemo(
    () =>
      Array.from(new Set(entries.map((entry) => entry.action).filter(Boolean))).sort(),
    [entries]
  );

  const filteredEntries = React.useMemo(() => {
    const searchLower = searchQuery.trim().toLowerCase();
    return entries.filter((entry) => {
      if (actionFilter !== "all" && entry.action !== actionFilter) {
        return false;
      }

      if (!searchLower) {
        return true;
      }

      return (
        entry.action.toLowerCase().includes(searchLower) ||
        entry.entity.toLowerCase().includes(searchLower) ||
        entry.entityId.toLowerCase().includes(searchLower) ||
        (entry.oldStatus ?? "").toLowerCase().includes(searchLower) ||
        (entry.newStatus ?? "").toLowerCase().includes(searchLower) ||
        (entry.targetReferenceNo ?? "").toLowerCase().includes(searchLower) ||
        (entry.actorName ?? "").toLowerCase().includes(searchLower) ||
        (entry.actorEmail ?? "").toLowerCase().includes(searchLower) ||
        entry.metadataSearchText.toLowerCase().includes(searchLower)
      );
    });
  }, [entries, actionFilter, searchQuery]);

  const paginated = React.useMemo(
    () => paginateItems(filteredEntries, currentPage, DEFAULT_PAGE_SIZE),
    [filteredEntries, currentPage]
  );

  React.useEffect(() => {
    if (currentPage !== paginated.currentPage) {
      setCurrentPage(paginated.currentPage);
    }
  }, [currentPage, paginated.currentPage]);

  const hasActiveFilters =
    actionFilter !== "all" || searchQuery.trim().length > 0;

  const handleReset = () => {
    setActionFilter("all");
    setSearchQuery("");
    setCurrentPage(1);
    replaceUrlShallow("all", "", 1);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wider text-primary uppercase">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Administrator Governance &amp; Security
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Parish Audit Logs
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Immutable activity trail of request submissions, reviews, scheduled
            claim dates, and remarks ({isTruncated ? "latest 500 entries" : `${entries.length} recorded entries`}).
          </p>
        </div>

        <div className="text-xs text-muted-foreground tabular-nums">
          Showing{" "}
          <span className="font-semibold text-foreground">
            {filteredEntries.length === 0
              ? 0
              : `${paginated.startIndex}–${paginated.endIndex} of ${filteredEntries.length}`}
          </span>{" "}
          matching {filteredEntries.length === 1 ? "event" : "events"} (of{" "}
          {entries.length} total)
        </div>
      </header>

      {/* Filter Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 shadow-xs sm:flex-row sm:items-center">
        <search aria-label="Search parish audit logs" className="relative flex-1">
          <label htmlFor="audit-search" className="sr-only">
            Search audit logs
          </label>
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            id="audit-search"
            type="search"
            name="q"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setCurrentPage(1);
            }}
            placeholder="Search reference no., actor name/email, action, or remarks..."
            className="h-9 w-full rounded-lg border border-input bg-background pr-3 pl-9 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </search>

        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="audit-action-filter" className="sr-only">
            Filter by audit action
          </label>
          <select
            id="audit-action-filter"
            name="action"
            value={actionFilter}
            onChange={(e) => {
              const nextAction = e.target.value;
              setActionFilter(nextAction);
              setCurrentPage(1);
              replaceUrlShallow(nextAction, searchQuery, 1);
            }}
            className="h-9 rounded-lg border border-input bg-background px-3 text-xs font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="all">All Actions</option>
            {distinctActions.map((act) => (
              <option key={act} value={act}>
                {formatRequestStatus(act)}
              </option>
            ))}
          </select>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-medium text-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Audit Entries */}
      {filteredEntries.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card p-12 text-center">
          <History
            className="h-9 w-9 text-muted-foreground"
            aria-hidden="true"
          />
          <h2 className="mt-3 text-base font-semibold text-foreground">
            No audit events matched
          </h2>
          <p className="mt-1 max-w-md text-sm text-muted-foreground">
            No audit entries match your current filter criteria.
          </p>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleReset}
              className="mt-4 inline-flex h-9 items-center rounded-lg border border-border bg-background px-4 text-xs font-semibold text-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              View All Audit Events
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-xs">
            <div
              tabIndex={0}
              role="region"
              aria-labelledby="audit-logs-caption"
              className="responsive-table-wrapper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <table className="responsive-table text-xs">
                <caption id="audit-logs-caption" className="sr-only">
                  Parish audit logs
                </caption>
                <thead className="border-b border-border bg-muted text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                  <tr>
                    <th scope="col" className="px-4 py-3">
                      Timestamp (Manila)
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Action
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Actor
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Target Request
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Transition &amp; Details
                    </th>
                  </tr>
                </thead>
                <tbody
                  className="divide-y divide-border"
                  data-testid="audit-logs-rows"
                >
                  {paginated.items.map((log) => (
                    <tr
                      key={log.id}
                      className="align-top transition-colors hover:bg-muted/30"
                    >
                      <th
                        scope="row"
                        className="whitespace-nowrap px-4 py-3.5 font-normal text-muted-foreground"
                      >
                        {formatManilaTimestamp(log.createdAt)}
                      </th>

                      <td data-label="Action" className="px-4 py-3.5">
                        <span className="inline-flex rounded-md bg-secondary px-2 py-0.5 font-semibold text-secondary-foreground">
                          {formatRequestStatus(log.action)}
                        </span>
                      </td>

                      <td data-label="Actor" className="px-4 py-3.5">
                        <div className="w-full min-w-0 break-words sm:w-auto">
                          <p className="font-medium text-foreground">
                            {log.actorName ?? "System / Automated"}
                          </p>
                          <p className="text-[11px] break-all text-muted-foreground sm:break-words">
                            {log.actorEmail ?? "Database Trigger"}
                            {log.actorRole ? ` (${log.actorRole})` : ""}
                          </p>
                        </div>
                      </td>

                      <td data-label="Target Request" className="px-4 py-3.5">
                        {log.targetRequestId && log.targetReferenceNo ? (
                          <div className="w-full min-w-0 break-words sm:w-auto">
                            <Link
                              href={`/staff/requests/${log.targetRequestId}`}
                              className="rounded font-mono font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            >
                              {log.targetReferenceNo}
                            </Link>
                            {log.targetServiceType && (
                              <p className="text-[11px] text-muted-foreground">
                                {formatServiceTypeLabel(log.targetServiceType)}
                              </p>
                            )}
                          </div>
                        ) : (
                          <div className="w-full min-w-0 break-words sm:w-auto">
                            <span className="font-medium text-foreground">
                              {formatRequestStatus(log.entity)}
                            </span>
                            {log.entityId && (
                              <p className="font-mono text-[11px] text-muted-foreground">
                                {log.entityId.slice(0, 8)}...
                              </p>
                            )}
                          </div>
                        )}
                      </td>

                      <td
                        data-label="Transition & Details"
                        className="max-w-md px-4 py-3.5 text-foreground"
                      >
                        <div className="w-full min-w-0 space-y-1 break-words sm:w-auto">
                          {(log.oldStatus || log.newStatus) && (
                            <div className="flex flex-wrap items-center gap-1.5">
                              {log.oldStatus && (
                                <span className="rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
                                  {formatRequestStatus(log.oldStatus)}
                                </span>
                              )}
                              {log.oldStatus && log.newStatus && (
                                <span className="text-muted-foreground">→</span>
                              )}
                              {log.newStatus && (
                                <span className="rounded bg-info/15 px-1.5 py-0.5 text-[11px] font-semibold text-info">
                                  {formatRequestStatus(log.newStatus)}
                                </span>
                              )}
                            </div>
                          )}

                          {log.claimDate && (
                            <p className="text-[11px] text-success">
                              Claim Date: {formatReadableDate(log.claimDate)}
                            </p>
                          )}

                          {log.remarks && (
                            <p className="text-[11px] text-muted-foreground">
                              Remarks: {log.remarks}
                            </p>
                          )}

                          {!log.oldStatus &&
                            !log.newStatus &&
                            !log.claimDate &&
                            !log.remarks && (
                              <span className="text-[11px] text-muted-foreground">
                                —
                              </span>
                            )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <PaginationControls
            currentPage={paginated.currentPage}
            totalPages={paginated.totalPages}
            totalItems={paginated.totalItems}
            startIndex={paginated.startIndex}
            endIndex={paginated.endIndex}
            onPageChange={(nextPage) => {
              setCurrentPage(nextPage);
              replaceUrlShallow(actionFilter, searchQuery, nextPage);
            }}
            ariaLabel="Audit logs"
            itemLabel="audit events"
          />
        </div>
      )}
    </div>
  );
}
