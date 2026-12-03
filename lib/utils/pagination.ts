export const DEFAULT_PAGE_SIZE = 5;

export interface PaginatedSlice<T> {
  items: T[];
  totalItems: number;
  pageSize: number;
  currentPage: number;
  totalPages: number;
  startIndex: number;
  endIndex: number;
}

const MONTH_KEY_REGEX = /^(\d{4})-(0[1-9]|1[0-2])$/;

/**
 * Slices an array into a clamped 1-based page window (defaulting to 5 per page).
 */
export function paginateItems<T>(
  items: readonly T[],
  page: number,
  pageSize: number = DEFAULT_PAGE_SIZE
): PaginatedSlice<T> {
  const safePageSize =
    Number.isFinite(pageSize) && pageSize >= 1
      ? Math.floor(pageSize)
      : DEFAULT_PAGE_SIZE;
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / safePageSize));
  const rawPage =
    Number.isFinite(page) && page >= 1 ? Math.floor(page) : 1;
  const currentPage = Math.min(rawPage, totalPages);

  if (totalItems === 0) {
    return {
      items: [],
      totalItems: 0,
      pageSize: safePageSize,
      currentPage: 1,
      totalPages: 1,
      startIndex: 0,
      endIndex: 0,
    };
  }

  const sliceStart = (currentPage - 1) * safePageSize;
  const sliceEnd = Math.min(sliceStart + safePageSize, totalItems);

  return {
    items: items.slice(sliceStart, sliceEnd),
    totalItems,
    pageSize: safePageSize,
    currentPage,
    totalPages,
    startIndex: sliceStart + 1,
    endIndex: sliceEnd,
  };
}

/**
 * Builds compact page buttons (returning all numbers up to 7 pages, or
 * 1 ... [current-1, current, current+1] ... totalPages for larger sets).
 */
export function buildPaginationRange(
  currentPage: number,
  totalPages: number
): Array<number | "ellipsis"> {
  if (totalPages <= 1) return [1];
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }

  const safeCurrent = Math.min(Math.max(1, Math.floor(currentPage)), totalPages);
  const pages: Array<number | "ellipsis"> = [1];

  const windowStart = Math.max(2, safeCurrent - 1);
  const windowEnd = Math.min(totalPages - 1, safeCurrent + 1);

  if (windowStart > 2) {
    pages.push("ellipsis");
  }

  for (let p = windowStart; p <= windowEnd; p += 1) {
    pages.push(p);
  }

  if (windowEnd < totalPages - 1) {
    pages.push("ellipsis");
  }

  pages.push(totalPages);
  return pages;
}

/** Parses a 1-based page URL query parameter, returning 1 when invalid. */
export function parsePositivePageParam(raw?: string | null): number {
  if (!raw) return 1;
  const parsed = Number.parseInt(raw.trim(), 10);
  if (!Number.isFinite(parsed) || parsed < 1) return 1;
  return parsed;
}

/**
 * Converts an ISO timestamp into its Asia/Manila `YYYY-MM` month key.
 */
export function getManilaMonthKey(
  isoTimestamp: string | null | undefined
): string | null {
  if (!isoTimestamp) return null;
  const dt = new Date(isoTimestamp);
  if (Number.isNaN(dt.getTime())) return null;

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(dt);

  const year = parts.find((p) => p.type === "year")?.value;
  const month = parts.find((p) => p.type === "month")?.value;
  if (!year || !month) return null;
  return `${year}-${month}`;
}

/** Formats a `YYYY-MM` key as a readable label (e.g., "December 2026"). */
export function formatMonthKeyLabel(monthKey: string): string {
  const match = MONTH_KEY_REGEX.exec(monthKey.trim());
  if (!match) return monthKey;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const dt = new Date(Date.UTC(year, month - 1, 15, 12, 0, 0));
  return new Intl.DateTimeFormat("en-PH", {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  }).format(dt);
}

/** Splits an array into fixed-size chunks for safe Supabase `.in(...)` queries. */
export function chunkArray<T>(
  items: readonly T[],
  chunkSize: number = 80
): T[][] {
  if (items.length === 0) return [];
  const safeSize =
    Number.isFinite(chunkSize) && chunkSize >= 1 ? Math.floor(chunkSize) : 80;
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += safeSize) {
    chunks.push(items.slice(i, i + safeSize));
  }
  return chunks;
}
