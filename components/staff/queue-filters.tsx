"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Search, Filter } from "lucide-react";

const STATUS_TABS = [
  { value: "needs_action", label: "Needs Review" },
  { value: "pending", label: "Pending" },
  { value: "under_review", label: "Under Review" },
  { value: "returned", label: "Returned" },
  { value: "approved", label: "Approved" },
  { value: "declined", label: "Declined" },
  { value: "completed", label: "Completed" },
  { value: "all", label: "All" },
] as const;

interface QueueFiltersProps {
  currentStatus: string;
  currentService: string;
  currentSearch: string;
}

export function QueueFilters({
  currentStatus,
  currentService,
  currentSearch,
}: QueueFiltersProps): React.ReactElement {
  const router = useRouter();
  const [searchInput, setSearchInput] = React.useState(currentSearch);

  const navigateWithParams = (next: {
    status?: string;
    service?: string;
    q?: string;
  }) => {
    const params = new URLSearchParams();
    const status = next.status ?? currentStatus;
    const service = next.service ?? currentService;
    const q = next.q !== undefined ? next.q : searchInput;

    if (status && status !== "needs_action") params.set("status", status);
    if (service && service !== "all") params.set("service", service);
    if (q.trim()) params.set("q", q.trim());

    const query = params.toString();
    router.push(query ? `/staff/requests?${query}` : "/staff/requests");
  };

  const handleSearchSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    navigateWithParams({ q: searchInput });
  };

  return (
    <div className="space-y-4 rounded-xl border border-border bg-card p-4 shadow-xs">
      {/* Status Tabs */}
      <div className="flex flex-wrap gap-1.5">
        {STATUS_TABS.map((tab) => {
          const isActive = currentStatus === tab.value;
          return (
            <button
              key={tab.value}
              type="button"
              onClick={() => navigateWithParams({ status: tab.value })}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                isActive
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "bg-muted/60 text-muted-foreground hover:bg-accent hover:text-foreground"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Service Type & Search */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="flex items-center gap-2">
          <Filter
            className="h-4 w-4 shrink-0 text-muted-foreground"
            aria-hidden="true"
          />
          <select
            aria-label="Filter by service type"
            value={currentService}
            onChange={(e) => navigateWithParams({ service: e.target.value })}
            className="rounded-lg border border-input bg-background px-3 py-2 text-xs font-medium text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <option value="all">All Services</option>
            <option value="baptismal_cert">Baptismal Certificate</option>
            <option value="mass_intention">Mass Intention</option>
          </select>
        </div>

        <form onSubmit={handleSearchSubmit} className="flex flex-1 gap-2">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search reference no. (PK-...), name, or email..."
              className="w-full rounded-lg border border-input bg-background py-2 pl-9 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            />
          </div>
          <button
            type="submit"
            className="rounded-lg border border-border bg-card px-3.5 py-2 text-xs font-semibold text-card-foreground transition-colors hover:bg-accent"
          >
            Search
          </button>
        </form>
      </div>
    </div>
  );
}
