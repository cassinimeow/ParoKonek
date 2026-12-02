"use client";

import * as React from "react";
import { Filter, RefreshCw, Search } from "lucide-react";

export const QUEUE_STATUS_TABS = [
  { value: "needs_action", label: "Needs Review" },
  { value: "pending", label: "Pending" },
  { value: "under_review", label: "Under Review" },
  { value: "returned", label: "Returned" },
  { value: "approved", label: "Approved" },
  { value: "declined", label: "Declined" },
  { value: "completed", label: "Completed" },
  { value: "all", label: "All" },
] as const;

export type QueueStatusFilter = (typeof QUEUE_STATUS_TABS)[number]["value"];

interface QueueFiltersProps {
  currentStatus: QueueStatusFilter;
  currentService: string;
  searchQuery: string;
  statusCounts: Record<QueueStatusFilter, number>;
  isRefreshing?: boolean;
  onStatusChange: (status: QueueStatusFilter) => void;
  onServiceChange: (service: string) => void;
  onSearchChange: (query: string) => void;
  onSearchSubmit: () => void;
  onRefresh: () => void;
}

export function QueueFilters({
  currentStatus,
  currentService,
  searchQuery,
  statusCounts,
  isRefreshing = false,
  onStatusChange,
  onServiceChange,
  onSearchChange,
  onSearchSubmit,
  onRefresh,
}: QueueFiltersProps): React.ReactElement {
  const handleFormSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSearchSubmit();
  };

  return (
    <div className="space-y-4 rounded-xl border border-border bg-card p-4 shadow-xs">
      {/* Status Tabs + Quick Refresh */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="group"
          aria-label="Filter requests by status"
          className="flex flex-wrap gap-1.5"
        >
          {QUEUE_STATUS_TABS.map((tab) => {
            const isActive = currentStatus === tab.value;
            const count = statusCounts[tab.value] ?? 0;

            return (
              <button
                key={tab.value}
                type="button"
                aria-pressed={isActive}
                onClick={() => onStatusChange(tab.value)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                  isActive
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "bg-muted/60 text-muted-foreground hover:bg-accent hover:text-foreground"
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums leading-none ${
                    isActive
                      ? "bg-primary-foreground/20 text-primary-foreground"
                      : "bg-background/80 text-foreground"
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={isRefreshing}
          aria-label="Refresh queue from database"
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-accent hover:text-accent-foreground disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          <span>{isRefreshing ? "Refreshing..." : "Refresh"}</span>
        </button>
      </div>

      {/* Service Type & Instant Search */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex items-center gap-2">
          <Filter
            className="h-4 w-4 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
          <select
            id="queue-service-filter"
            name="serviceType"
            aria-label="Filter by service type"
            value={currentService}
            onChange={(e) => onServiceChange(e.target.value)}
            className="rounded-lg border border-input bg-background px-3 py-2 text-xs font-medium text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <option value="all">All Services</option>
            <option value="certificates">All Certificate Requests</option>
            <optgroup label="Featured Services (Big 3)">
              <option value="baptismal_cert">Baptismal Certificate</option>
              <option value="mass_intention">Mass Intention</option>
              <option value="first_communion_cert">
                1st Communion Certificate
              </option>
            </optgroup>
            <optgroup label="Other Parish Certificates">
              <option value="confirmation_cert">
                Confirmation (Kumpil) Certificate
              </option>
              <option value="good_moral_cert">Certificate of Good Moral</option>
              <option value="permission_cert">Parish Permission Letter</option>
              <option value="no_record_cert">Certificate of No Record</option>
            </optgroup>
          </select>
        </div>

        <form onSubmit={handleFormSubmit} className="flex flex-1 gap-2">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              id="queue-search"
              name="q"
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search reference no. (PK-...), name, or email..."
              aria-label="Search requests by reference number, name, or email"
              className="w-full rounded-lg border border-input bg-background py-2 pl-9 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            />
          </div>
          <button
            type="submit"
            className="rounded-lg border border-border bg-card px-3.5 py-2 text-xs font-semibold text-card-foreground transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            Search
          </button>
        </form>
      </div>
    </div>
  );
}
