export interface OfficeHourRule {
  day_of_week: number;
  day_name: string;
  is_open: boolean;
  open_time: string;
  close_time: string;
  break_start: string | null;
  break_end: string | null;
}

export interface ClosedDateRule {
  closed_date: string;
  reason: string;
}

export interface SchedulingValidationResult {
  valid: boolean;
  reason: string | null;
}

export function getManilaTodayIso(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

function parseIsoToUtcDate(dateIso: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) {
    return null;
  }
  const [year, month, day] = dateIso.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date;
}

export function addCalendarDaysIso(dateIso: string, days: number): string {
  const date = parseIsoToUtcDate(dateIso);
  if (!date) return dateIso;
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Returns 0 (Sunday) .. 6 (Saturday) for a YYYY-MM-DD date string, or null if invalid. */
export function getIsoDayOfWeek(dateIso: string): number | null {
  const date = parseIsoToUtcDate(dateIso);
  return date ? date.getUTCDay() : null;
}

export function checkDateAvailability(
  dateIso: string,
  officeHours: readonly OfficeHourRule[],
  closedDates: readonly ClosedDateRule[]
): SchedulingValidationResult {
  const date = parseIsoToUtcDate(dateIso);
  if (!date) {
    return { valid: false, reason: "Please choose a valid calendar date." };
  }

  const closedMatch = closedDates.find((item) => item.closed_date === dateIso);
  if (closedMatch) {
    return {
      valid: false,
      reason: `Parish office is closed on this date (${closedMatch.reason}).`,
    };
  }

  const dayOfWeek = date.getUTCDay();
  const hourRule = officeHours.find((item) => item.day_of_week === dayOfWeek);
  if (hourRule && !hourRule.is_open) {
    return {
      valid: false,
      reason: `Parish office is closed on ${hourRule.day_name}s.`,
    };
  }

  return { valid: true, reason: null };
}

/**
 * Computes the earliest valid parish claim date starting from `todayIso`,
 * counting `workingDaysRequired` open parish days (default 3 for Baptismal Certificates).
 * When `workingDaysRequired === 0`, returns `todayIso` or the next open parish day.
 */
export function computeEarliestClaimDateIso(
  todayIso: string,
  workingDaysRequired: number,
  officeHours: readonly OfficeHourRule[],
  closedDates: readonly ClosedDateRule[]
): string {
  if (workingDaysRequired <= 0) {
    let candidate = todayIso;
    for (let i = 0; i < 60; i += 1) {
      if (checkDateAvailability(candidate, officeHours, closedDates).valid) {
        return candidate;
      }
      candidate = addCalendarDaysIso(candidate, 1);
    }
    return todayIso;
  }

  let countedWorkingDays = 0;
  let candidate = todayIso;

  for (let i = 0; i < 90; i += 1) {
    candidate = addCalendarDaysIso(candidate, 1);
    if (checkDateAvailability(candidate, officeHours, closedDates).valid) {
      countedWorkingDays += 1;
      if (countedWorkingDays >= workingDaysRequired) {
        return candidate;
      }
    }
  }

  return addCalendarDaysIso(todayIso, workingDaysRequired);
}

export function validateClaimDateForRequest(params: {
  claimDateIso: string;
  earliestDateIso: string;
  todayIso: string;
  officeHours: readonly OfficeHourRule[];
  closedDates: readonly ClosedDateRule[];
  processingWorkingDays: number;
}): SchedulingValidationResult {
  const {
    claimDateIso,
    earliestDateIso,
    todayIso,
    officeHours,
    closedDates,
    processingWorkingDays,
  } = params;

  const availability = checkDateAvailability(
    claimDateIso,
    officeHours,
    closedDates
  );
  if (!availability.valid) {
    return availability;
  }

  if (claimDateIso < todayIso) {
    return {
      valid: false,
      reason: "Claim date cannot be in the past.",
    };
  }

  if (claimDateIso < earliestDateIso) {
    return {
      valid: false,
      reason:
        processingWorkingDays > 0
          ? `Requires at least ${processingWorkingDays} working days processing (earliest valid date: ${earliestDateIso}).`
          : `Earliest valid claim date is ${earliestDateIso}.`,
    };
  }

  return { valid: true, reason: null };
}

export function getUpcomingValidClaimDates(params: {
  startDateIso: string;
  officeHours: readonly OfficeHourRule[];
  closedDates: readonly ClosedDateRule[];
  count?: number;
}): string[] {
  const { startDateIso, officeHours, closedDates, count = 5 } = params;
  const results: string[] = [];
  let cursor = startDateIso;

  for (let i = 0; i < 60 && results.length < count; i += 1) {
    if (checkDateAvailability(cursor, officeHours, closedDates).valid) {
      results.push(cursor);
    }
    cursor = addCalendarDaysIso(cursor, 1);
  }

  return results;
}

export function formatReadableDate(dateIso: string): string {
  const date = parseIsoToUtcDate(dateIso);
  if (!date) return dateIso;
  return date.toLocaleDateString("en-PH", {
    timeZone: "UTC",
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

/**
 * Computes the QR ticket `valid_until` timestamptz (end of day in Asia/Manila)
 * by advancing `validityWorkingDays` open parish days from `claimDateIso`
 * (per policy: valid from scheduled claim date until 7 working days thereafter).
 */
export function computeTicketExpiryTimestamptz(
  claimDateIso: string,
  validityWorkingDays: number,
  officeHours: readonly OfficeHourRule[],
  closedDates: readonly ClosedDateRule[]
): string {
  const targetWorkingDays = Math.max(1, validityWorkingDays);
  let counted = 0;
  let candidate = claimDateIso;

  for (let i = 0; i < 120; i += 1) {
    candidate = addCalendarDaysIso(candidate, 1);
    if (checkDateAvailability(candidate, officeHours, closedDates).valid) {
      counted += 1;
      if (counted >= targetWorkingDays) {
        return new Date(`${candidate}T23:59:59+08:00`).toISOString();
      }
    }
  }

  const fallbackIso = addCalendarDaysIso(claimDateIso, targetWorkingDays);
  return new Date(`${fallbackIso}T23:59:59+08:00`).toISOString();
}
