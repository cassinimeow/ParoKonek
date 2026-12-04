"use client";

import * as React from "react";
import { Calendar, ChevronLeft, ChevronRight, X } from "lucide-react";

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

const SHORT_WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"] as const;

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function toIsoDate(year: number, monthIdx: number, day: number): string {
  return `${year}-${pad2(monthIdx + 1)}-${pad2(day)}`;
}

function parseIsoParts(
  iso: string
): { year: number; monthIdx: number; day: number } | null {
  if (!ISO_DATE_REGEX.test(iso)) return null;
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m || !d) return null;
  return { year: y, monthIdx: m - 1, day: d };
}

function formatDisplayValue(value: string): string {
  const parts = parseIsoParts(value);
  if (!parts) return value;
  const dt = new Date(Date.UTC(parts.year, parts.monthIdx, parts.day, 12, 0, 0));
  if (Number.isNaN(dt.getTime())) return value;
  return dt.toLocaleDateString("en-PH", {
    timeZone: "UTC",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

function getTodayManilaIsoClient(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export interface DatePickerFieldProps {
  id: string;
  name?: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  placeholder?: string;
  minDateIso?: string;
  maxDateIso?: string;
  minYear?: number;
  maxYear?: number;
  disabledDates?: Record<string, string>;
  allowedDaysOfWeek?: number[];
  allowApproximateMonthYear?: boolean;
  clearable?: boolean;
  disabled?: boolean;
  ariaInvalid?: boolean;
  ariaDescribedBy?: string;
}

/**
 * Zero-dependency interactive calendar popover so parishioners select dates
 * directly without manual typing. Supports exact dates (with min/max, closed
 * dates, and active weekday schedule constraints), quick Year/Month navigation
 * for historical records, and an optional "Month & Year only" mode.
 */
export function DatePickerField({
  id,
  name,
  value,
  onChange,
  onBlur,
  placeholder = "Select a date",
  minDateIso,
  maxDateIso,
  minYear = 1920,
  maxYear,
  disabledDates,
  allowedDaysOfWeek,
  allowApproximateMonthYear = false,
  clearable = false,
  disabled = false,
  ariaInvalid = false,
  ariaDescribedBy,
}: DatePickerFieldProps): React.ReactElement {
  const popoverId = `${id}-calendar-popover`;
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const triggerRef = React.useRef<HTMLButtonElement | null>(null);
  const dayRefs = React.useRef<Record<number, HTMLButtonElement | null>>({});

  const todayIso = React.useMemo(() => getTodayManilaIsoClient(), []);
  const todayParts = React.useMemo(
    () => parseIsoParts(todayIso) ?? { year: 2026, monthIdx: 0, day: 1 },
    [todayIso]
  );

  const effectiveMaxYear =
    maxYear ??
    (maxDateIso
      ? (parseIsoParts(maxDateIso)?.year ?? todayParts.year)
      : todayParts.year + 2);
  const effectiveMinYear = minDateIso
    ? Math.max(minYear, parseIsoParts(minDateIso)?.year ?? minYear)
    : minYear;

  const initialAnchor = React.useMemo(() => {
    const parsedVal = parseIsoParts(value);
    if (parsedVal) return parsedVal;
    const parsedMin = minDateIso ? parseIsoParts(minDateIso) : null;
    if (parsedMin) return parsedMin;
    return todayParts;
  }, [value, minDateIso, todayParts]);

  const [isOpen, setIsOpen] = React.useState(false);
  const [viewYear, setViewYear] = React.useState(initialAnchor.year);
  const [viewMonth, setViewMonth] = React.useState(initialAnchor.monthIdx);
  const [approxMode, setApproxMode] = React.useState(false);
  const [approxMonth, setApproxMonth] = React.useState<string>("");

  React.useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
        onBlur?.();
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        setIsOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onBlur]);

  const handleToggleOpen = () => {
    if (disabled) return;
    if (!isOpen) {
      const parsedVal = parseIsoParts(value);
      if (parsedVal) {
        setViewYear(parsedVal.year);
        setViewMonth(parsedVal.monthIdx);
        setApproxMode(false);
      } else if (value && allowApproximateMonthYear && !ISO_DATE_REGEX.test(value)) {
        const yearMatch = value.match(/\b(19\d{2}|20\d{2})\b/);
        if (yearMatch) setViewYear(Number(yearMatch[1]));
        const foundMonth = MONTH_NAMES.find((m) =>
          value.toLowerCase().includes(m.toLowerCase())
        );
        setApproxMonth(foundMonth ?? "");
        setApproxMode(true);
      } else {
        const anchor = minDateIso ? parseIsoParts(minDateIso) ?? todayParts : todayParts;
        setViewYear(anchor.year);
        setViewMonth(anchor.monthIdx);
      }
    }
    setIsOpen((prev) => !prev);
  };

  const yearOptions = React.useMemo(() => {
    const out: number[] = [];
    for (let y = effectiveMaxYear; y >= effectiveMinYear; y -= 1) {
      out.push(y);
    }
    return out;
  }, [effectiveMinYear, effectiveMaxYear]);

  const firstDayOfWeek = new Date(Date.UTC(viewYear, viewMonth, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(viewYear, viewMonth + 1, 0)).getUTCDate();

  const isDateDisabled = React.useCallback(
    (iso: string, dow: number): { disabled: boolean; reason?: string } => {
      if (minDateIso && iso < minDateIso) {
        return {
          disabled: true,
          reason: `Earliest allowed date is ${formatDisplayValue(minDateIso)}`,
        };
      }
      if (maxDateIso && iso > maxDateIso) {
        return {
          disabled: true,
          reason: `Latest allowed date is ${formatDisplayValue(maxDateIso)}`,
        };
      }
      if (disabledDates && iso in disabledDates) {
        return { disabled: true, reason: `Parish closed: ${disabledDates[iso]}` };
      }
      if (
        allowedDaysOfWeek &&
        allowedDaysOfWeek.length > 0 &&
        !allowedDaysOfWeek.includes(dow)
      ) {
        return {
          disabled: true,
          reason: "No active Mass schedule on this weekday",
        };
      }
      return { disabled: false };
    },
    [minDateIso, maxDateIso, disabledDates, allowedDaysOfWeek]
  );

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      if (viewYear > effectiveMinYear) {
        setViewYear((y) => y - 1);
        setViewMonth(11);
      }
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      if (viewYear < effectiveMaxYear) {
        setViewYear((y) => y + 1);
        setViewMonth(0);
      }
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleSelectDay = (day: number) => {
    const iso = toIsoDate(viewYear, viewMonth, day);
    onChange(iso);
    onBlur?.();
    setIsOpen(false);
    triggerRef.current?.focus();
  };

  const handleDayGridKeyDown = (
    event: React.KeyboardEvent<HTMLButtonElement>,
    day: number
  ) => {
    let delta = 0;
    if (event.key === "ArrowLeft") delta = -1;
    else if (event.key === "ArrowRight") delta = 1;
    else if (event.key === "ArrowUp") delta = -7;
    else if (event.key === "ArrowDown") delta = 7;
    else if (event.key === "Home") {
      const dow = (firstDayOfWeek + day - 1) % 7;
      delta = -dow;
    } else if (event.key === "End") {
      const dow = (firstDayOfWeek + day - 1) % 7;
      delta = 6 - dow;
    } else {
      return;
    }

    event.preventDefault();
    let targetDay = Math.min(daysInMonth, Math.max(1, day + delta));
    const step = delta >= 0 ? 1 : -1;
    while (targetDay >= 1 && targetDay <= daysInMonth) {
      const btn = dayRefs.current[targetDay];
      if (btn && !btn.disabled) {
        btn.focus();
        return;
      }
      targetDay += step;
    }
  };

  const firstFocusableDay = React.useMemo(() => {
    const selectedParts = parseIsoParts(value);
    if (
      selectedParts &&
      selectedParts.year === viewYear &&
      selectedParts.monthIdx === viewMonth
    ) {
      return selectedParts.day;
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      const iso = toIsoDate(viewYear, viewMonth, d);
      const dow = (firstDayOfWeek + d - 1) % 7;
      const check = isDateDisabled(iso, dow);
      if (!check.disabled) return d;
    }
    return 1;
  }, [value, viewYear, viewMonth, daysInMonth, firstDayOfWeek, isDateDisabled]);

  const handleApplyApproximate = () => {
    const formatted = approxMonth ? `${approxMonth} ${viewYear}` : `${viewYear}`;
    onChange(formatted);
    onBlur?.();
    setIsOpen(false);
    triggerRef.current?.focus();
  };

  const displayLabel = value ? formatDisplayValue(value) : "";

  return (
    <div ref={containerRef} className="relative">
      {name && <input type="hidden" name={name} value={value} />}

      <div className="relative flex items-center">
        <button
          ref={triggerRef}
          id={id}
          type="button"
          disabled={disabled}
          aria-expanded={isOpen}
          aria-controls={popoverId}
          aria-describedby={ariaDescribedBy}
          data-invalid={ariaInvalid ? "true" : undefined}
          onClick={handleToggleOpen}
          className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border bg-background px-3 py-2 text-left text-base transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60 sm:text-sm ${
            ariaInvalid ? "border-destructive" : "border-input"
          }`}
        >
          <span className="flex min-w-0 items-center gap-2.5">
            <Calendar
              className="h-4 w-4 shrink-0 text-primary"
              aria-hidden="true"
            />
            <span
              className={`truncate ${
                displayLabel ? "font-medium text-foreground" : "text-muted-foreground"
              }`}
            >
              {displayLabel || placeholder}
            </span>
          </span>
        </button>

        {clearable && value && !disabled && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onChange("");
            }}
            aria-label="Clear selected date"
            className="absolute right-2 rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      {isOpen && (
        <div
          id={popoverId}
          role="dialog"
          aria-label="Calendar date picker"
          className="pk-popover-in absolute left-0 top-full z-40 mt-2 w-full min-w-[280px] max-w-[min(22rem,calc(100vw-2rem))] rounded-lg border border-border bg-card p-3.5 text-card-foreground shadow-xl"
        >
          {allowApproximateMonthYear && (
            <div
              role="group"
              aria-label="Date precision"
              className="mb-3 grid grid-cols-2 gap-1 rounded-lg border border-border bg-muted/60 p-1"
            >
              <button
                type="button"
                aria-pressed={!approxMode}
                onClick={() => setApproxMode(false)}
                className={`rounded-md px-2 py-1.5 text-xs font-semibold transition-colors ${
                  !approxMode
                    ? "bg-card text-primary shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Exact Date
              </button>
              <button
                type="button"
                aria-pressed={approxMode}
                onClick={() => setApproxMode(true)}
                className={`rounded-md px-2 py-1.5 text-xs font-semibold transition-colors ${
                  approxMode
                    ? "bg-card text-primary shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Month / Year Only
              </button>
            </div>
          )}

          {approxMode && allowApproximateMonthYear ? (
            <div className="space-y-3">
              <p className="text-xs text-muted-foreground">
                Don&apos;t remember the exact day? Pick the approximate year and
                month below.
              </p>

              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label
                    htmlFor={`${id}-approx-month`}
                    className="block text-xs font-semibold text-foreground"
                  >
                    Month (Optional)
                  </label>
                  <select
                    id={`${id}-approx-month`}
                    value={approxMonth}
                    onChange={(e) => setApproxMonth(e.target.value)}
                    className="h-9 w-full rounded-lg border border-input bg-background px-2 text-xs text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    <option value="">Any / Unsure</option>
                    {MONTH_NAMES.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor={`${id}-approx-year`}
                    className="block text-xs font-semibold text-foreground"
                  >
                    Year
                  </label>
                  <select
                    id={`${id}-approx-year`}
                    value={viewYear}
                    onChange={(e) => setViewYear(Number(e.target.value))}
                    className="h-9 w-full rounded-lg border border-input bg-background px-2 text-xs text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    {yearOptions.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <button
                type="button"
                onClick={handleApplyApproximate}
                className="inline-flex min-h-9 w-full items-center justify-center rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-ring"
              >
                Use {approxMonth ? `${approxMonth} ${viewYear}` : `${viewYear}`}
              </button>
            </div>
          ) : (
            <>
              {/* Month & Year Navigation */}
              <div className="mb-3 flex items-center justify-between gap-1.5">
                <button
                  type="button"
                  onClick={handlePrevMonth}
                  aria-label="Previous month"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>

                <div className="flex flex-1 items-center gap-1.5">
                  <select
                    aria-label="Select month"
                    value={viewMonth}
                    onChange={(e) => setViewMonth(Number(e.target.value))}
                    className="h-8 min-w-0 flex-1 rounded-lg border border-input bg-background px-2 text-xs font-semibold text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    {MONTH_NAMES.map((month, idx) => (
                      <option key={month} value={idx}>
                        {month}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Select year"
                    value={viewYear}
                    onChange={(e) => setViewYear(Number(e.target.value))}
                    className="h-8 w-20 shrink-0 rounded-lg border border-input bg-background px-1.5 text-xs font-semibold text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    {yearOptions.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={handleNextMonth}
                  aria-label="Next month"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              {/* Weekday Labels */}
              <div className="mb-1 grid grid-cols-7 text-center text-xs font-semibold text-muted-foreground">
                {SHORT_WEEKDAYS.map((day) => (
                  <span key={day} className="py-1">
                    {day}
                  </span>
                ))}
              </div>

              {/* Calendar Grid */}
              <div
                role="grid"
                aria-label={`${MONTH_NAMES[viewMonth]} ${viewYear}`}
                className="space-y-1"
              >
                {(() => {
                  const totalCells = firstDayOfWeek + daysInMonth;
                  const rowCount = Math.ceil(totalCells / 7);
                  return Array.from({ length: rowCount }, (_, rowIdx) => (
                    <div key={`row-${rowIdx}`} role="row" className="grid grid-cols-7 gap-1">
                      {Array.from({ length: 7 }, (__, colIdx) => {
                        const cellIdx = rowIdx * 7 + colIdx;
                        const day = cellIdx - firstDayOfWeek + 1;
                        if (day < 1 || day > daysInMonth) {
                          return <span key={`empty-${rowIdx}-${colIdx}`} aria-hidden="true" />;
                        }
                        const iso = toIsoDate(viewYear, viewMonth, day);
                        const check = isDateDisabled(iso, colIdx);
                        const isSelected = value === iso;
                        const isToday = iso === todayIso;
                        const isClosed = Boolean(disabledDates && iso in disabledDates);

                        return (
                          <div key={iso} role="gridcell">
                            <button
                              ref={(el) => {
                                dayRefs.current[day] = el;
                              }}
                              type="button"
                              disabled={check.disabled}
                              tabIndex={day === firstFocusableDay ? 0 : -1}
                              title={check.reason}
                              aria-label={`${MONTH_NAMES[viewMonth]} ${day}, ${viewYear}${check.reason ? ` (${check.reason})` : ""}`}
                              aria-pressed={isSelected}
                              onClick={() => handleSelectDay(day)}
                              onKeyDown={(e) => handleDayGridKeyDown(e, day)}
                              className={`inline-flex h-10 w-full items-center justify-center rounded-md text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring ${
                                isSelected
                                  ? "bg-primary font-bold text-primary-foreground"
                                  : check.disabled
                                  ? isClosed
                                    ? "cursor-not-allowed bg-destructive/10 text-destructive/60 line-through"
                                    : "cursor-not-allowed text-muted-foreground/40"
                                  : isToday
                                  ? "border border-primary/50 bg-secondary text-secondary-foreground font-semibold hover:bg-primary hover:text-primary-foreground"
                                  : "text-foreground hover:bg-accent hover:text-accent-foreground"
                              }`}
                            >
                              {day}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  ));
                })()}
              </div>

              {disabledDates && Object.keys(disabledDates).length > 0 && (
                <p className="mt-2.5 border-t border-border pt-2 text-xs text-muted-foreground">
                  Crossed-out dates indicate parish office closures or holidays.
                </p>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
