"use client";

import * as React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { buildPaginationRange } from "@/lib/utils/pagination";

export interface PaginationControlsProps {
  currentPage: number;
  totalPages: number;
  totalItems: number;
  startIndex: number;
  endIndex: number;
  onPageChange: (page: number) => void;
  /** Distinct accessible name (avoid including the word "navigation"). */
  ariaLabel: string;
  itemLabel?: string;
  className?: string;
}

/**
 * Shared accessible pagination bar supporting light/dark semantic tokens,
 * keyboard focus indicators, and compact ellipsis ranges for 5-per-page lists.
 */
export function PaginationControls({
  currentPage,
  totalPages,
  totalItems,
  startIndex,
  endIndex,
  onPageChange,
  ariaLabel,
  itemLabel = "items",
  className = "",
}: PaginationControlsProps): React.ReactElement | null {
  if (totalItems === 0) {
    return null;
  }

  const pageRange = buildPaginationRange(currentPage, totalPages);

  return (
    <nav
      aria-label={ariaLabel}
      className={`flex flex-col gap-3 rounded-xl border border-border bg-card px-4 py-3 text-xs shadow-xs sm:flex-row sm:items-center sm:justify-between ${className}`}
    >
      <p className="text-muted-foreground tabular-nums">
        Showing{" "}
        <span className="font-semibold text-foreground">
          {startIndex}–{endIndex}
        </span>{" "}
        of{" "}
        <span className="font-semibold text-foreground">{totalItems}</span>{" "}
        {itemLabel}
      </p>

      {totalPages > 1 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[11px] font-medium text-muted-foreground tabular-nums">
            Page {currentPage} of {totalPages}
          </span>

          <button
            type="button"
            disabled={currentPage <= 1}
            onClick={() => onPageChange(currentPage - 1)}
            aria-label="Previous page"
            className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-accent hover:text-accent-foreground disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Previous</span>
          </button>

          <div className="flex flex-wrap items-center gap-1">
            {pageRange.map((entry, idx) => {
              if (entry === "ellipsis") {
                return (
                  <span
                    key={`ellipsis-${idx}`}
                    aria-hidden="true"
                    className="inline-flex min-h-9 min-w-7 items-center justify-center px-1 text-muted-foreground select-none"
                  >
                    …
                  </span>
                );
              }

              const isActive = entry === currentPage;
              return (
                <button
                  key={entry}
                  type="button"
                  onClick={() => onPageChange(entry)}
                  aria-current={isActive ? "page" : undefined}
                  aria-label={`Page ${entry}`}
                  className={`inline-flex min-h-9 min-w-9 items-center justify-center rounded-lg border px-2.5 py-1.5 text-xs font-semibold tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                    isActive
                      ? "border-primary bg-primary text-primary-foreground shadow-xs"
                      : "border-border bg-background text-foreground hover:bg-accent hover:text-accent-foreground"
                  }`}
                >
                  {entry}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={currentPage >= totalPages}
            onClick={() => onPageChange(currentPage + 1)}
            aria-label="Next page"
            className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-accent hover:text-accent-foreground disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <span>Next</span>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}
    </nav>
  );
}
