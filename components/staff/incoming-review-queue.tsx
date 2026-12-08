"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, Inbox } from "lucide-react";
import { PaginationControls } from "@/components/pagination-controls";
import { DEFAULT_PAGE_SIZE, paginateItems } from "@/lib/utils/pagination";
import {
  formatRequestStatus,
  formatServiceTypeLabel,
  REQUEST_STATUS_BADGE,
} from "@/lib/utils/requests-display";
import type { RequestStatus, ServiceType } from "@/types/database";

export interface IncomingReviewQueueItem {
  id: string;
  referenceNo: string;
  status: RequestStatus;
  serviceType: ServiceType;
  requesterName: string;
  isWalkIn: boolean;
  queueNumber: string | null;
  subtitle: string;
  createdAtLabel: string;
}

interface IncomingReviewQueueProps {
  items: IncomingReviewQueueItem[];
}

export function IncomingReviewQueue({
  items,
}: IncomingReviewQueueProps): React.ReactElement {
  const [currentPage, setCurrentPage] = React.useState(1);

  const paginated = React.useMemo(
    () => paginateItems(items, currentPage, DEFAULT_PAGE_SIZE),
    [items, currentPage]
  );

  React.useEffect(() => {
    if (currentPage !== paginated.currentPage) {
      setCurrentPage(paginated.currentPage);
    }
  }, [currentPage, paginated.currentPage]);

  if (items.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border bg-card p-10 text-center">
        <Inbox className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
        <p className="mt-3 text-sm font-semibold text-foreground">
          All caught up!
        </p>
        <p className="mt-1 max-w-sm text-xs text-muted-foreground">
          There are no pending or under-review parishioner requests right now.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div
        className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card"
        data-testid="staff-dashboard-incoming-items"
      >
        {paginated.items.map((req) => (
          <Link
            key={req.id}
            href={`/staff/requests/${req.id}`}
            className="group flex flex-col justify-between gap-3 p-4 transition-colors hover:bg-accent/40 sm:flex-row sm:items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-semibold text-primary">
                  {req.referenceNo}
                </span>
                {req.isWalkIn && req.queueNumber && (
                  <span className="inline-flex items-center rounded-md bg-secondary px-2 py-0.5 font-mono text-xs font-bold text-secondary-foreground">
                    Walk-In · {req.queueNumber}
                  </span>
                )}
                <span
                  className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold ${REQUEST_STATUS_BADGE[req.status]}`}
                >
                  {formatRequestStatus(req.status)}
                </span>
                <span className="text-xs font-medium text-foreground">
                  {formatServiceTypeLabel(req.serviceType)}
                </span>
              </div>
              <p className="truncate text-sm font-medium text-foreground">
                {req.requesterName}{" "}
                <span className="font-normal text-muted-foreground">
                  — {req.subtitle}
                </span>
              </p>
              <p className="text-xs text-muted-foreground">
                Submitted {req.createdAtLabel}
              </p>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-primary">
              Inspect{" "}
              <ArrowRight
                className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </span>
          </Link>
        ))}
      </div>

      <PaginationControls
        currentPage={paginated.currentPage}
        totalPages={paginated.totalPages}
        totalItems={paginated.totalItems}
        startIndex={paginated.startIndex}
        endIndex={paginated.endIndex}
        onPageChange={setCurrentPage}
        ariaLabel="Incoming review queue"
        itemLabel="incoming requests"
      />
    </div>
  );
}
