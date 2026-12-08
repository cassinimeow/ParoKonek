import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowLeft,
  CalendarDays,
  CalendarOff,
  Clock,
  Mail,
  Phone,
} from "lucide-react";
import { PortalShell } from "@/components/portal/portal-shell";
import { resolvePublicPagePortalState } from "@/components/portal/portal-nav-items";
import { PublicHeader } from "@/components/public-header";
import { SiteFooter } from "@/components/site-footer";
import {
  DEFAULT_MASS_SCHEDULE_GROUPS,
  PARISH_INFO,
} from "@/lib/constants/parish";
import { getCurrentHeaderUser } from "@/lib/supabase/auth-user";
import { fetchPublicParishScheduleData } from "@/lib/supabase/parish-data";
import { format24hTimeTo12h } from "@/lib/utils/requests-display";
import { formatReadableDate } from "@/lib/utils/scheduling";
import type { Database } from "@/types/database";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `Mass & Office Schedules — ${PARISH_INFO.systemName}`,
  description: `Official Mass schedules, parish office hours, and contact information for ${PARISH_INFO.name}.`,
};

type MassScheduleRow = Database["public"]["Tables"]["mass_schedules"]["Row"];
type OfficeHourRow = Database["public"]["Tables"]["office_hours"]["Row"];

const SHORT_DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

interface DisplayMassSlot {
  key: string;
  timeLabel: string;
  label: string;
}

interface DisplayMassGroup {
  groupTitle: string;
  daysSubtitle: string;
  slots: DisplayMassSlot[];
}

function buildDisplayMassGroups(rows: MassScheduleRow[]): DisplayMassGroup[] {
  if (rows.length === 0) {
    return DEFAULT_MASS_SCHEDULE_GROUPS.map((g) => ({
      groupTitle: g.groupTitle,
      daysSubtitle: g.daysSubtitle,
      slots: g.slots.map((s) => ({
        key: `${g.groupTitle}-${s.timeLabel}`,
        timeLabel: s.timeLabel,
        label: s.label,
      })),
    }));
  }

  const sundayRows = rows.filter((r) => r.day_of_week === 0);
  const weekdayRows = rows.filter(
    (r) => r.day_of_week >= 1 && r.day_of_week <= 5
  );
  const saturdayRows = rows.filter((r) => r.day_of_week === 6);

  const groups: DisplayMassGroup[] = [];

  if (sundayRows.length > 0) {
    groups.push({
      groupTitle: "Sunday Masses",
      daysSubtitle: "Every Sunday",
      slots: sundayRows.map((r) => ({
        key: r.id,
        timeLabel: format24hTimeTo12h(r.mass_time),
        label: r.language,
      })),
    });
  }

  if (weekdayRows.length > 0) {
    const slotDaysMap = new Map<
      string,
      { time: string; language: string; days: number[] }
    >();
    for (const r of weekdayRows) {
      const cleanLabel = r.label.replace(/^[^-]+-\s*/, "").trim();
      const badgeText =
        cleanLabel && cleanLabel.toLowerCase() !== r.language.toLowerCase()
          ? cleanLabel
          : r.language;
      const mapKey = `${r.mass_time}|${badgeText}`;
      const existing = slotDaysMap.get(mapKey);
      if (existing) {
        if (!existing.days.includes(r.day_of_week)) {
          existing.days.push(r.day_of_week);
        }
      } else {
        slotDaysMap.set(mapKey, {
          time: r.mass_time,
          language: badgeText,
          days: [r.day_of_week],
        });
      }
    }

    const weekdaySlots: DisplayMassSlot[] = Array.from(slotDaysMap.entries())
      .sort((a, b) => a[1].time.localeCompare(b[1].time))
      .map(([mapKey, info]) => {
        const allWeekdays = info.days.length === 5;
        const dayHint = allWeekdays
          ? info.language
          : `${info.language} (${info.days
              .sort((x, y) => x - y)
              .map((d) => SHORT_DAYS[d])
              .join(", ")})`;
        return {
          key: mapKey,
          timeLabel: format24hTimeTo12h(info.time),
          label: dayHint,
        };
      });

    groups.push({
      groupTitle: "Weekday Masses",
      daysSubtitle: "Monday - Friday",
      slots: weekdaySlots,
    });
  }

  if (saturdayRows.length > 0) {
    groups.push({
      groupTitle: "Saturday Masses",
      daysSubtitle: "Saturday & Anticipated",
      slots: saturdayRows.map((r) => {
        const cleanLabel = r.label.replace(/^[^-]+-\s*/, "").trim();
        return {
          key: r.id,
          timeLabel: format24hTimeTo12h(r.mass_time),
          label: cleanLabel || r.language,
        };
      }),
    });
  }

  return groups;
}

function summarizeOfficeHours(rows: OfficeHourRow[]): {
  isFallback: boolean;
  rows: OfficeHourRow[];
} {
  return {
    isFallback: rows.length === 0,
    rows,
  };
}

export default async function SchedulesPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string }>;
}): Promise<React.ReactElement> {
  const [user, params, scheduleData] = await Promise.all([
    getCurrentHeaderUser(),
    searchParams,
    fetchPublicParishScheduleData(),
  ]);

  const { inPortal, backHref, backLabel } = resolvePublicPagePortalState(
    user?.role,
    params.from
  );

  const massGroups = buildDisplayMassGroups(scheduleData.massSchedules);
  const officeSummary = summarizeOfficeHours(scheduleData.officeHours);

  const pageContent = (
    <>
      <div className="space-y-3">
        <Link
          href={backHref}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{backLabel}</span>
        </Link>

        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-brand text-brand-foreground">
            <CalendarDays className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
              Mass Schedules, Office Hours &amp; Contact
            </h1>
            <p className="text-sm text-muted-foreground">
              Official parish schedule and contact directory of{" "}
              {PARISH_INFO.name}
            </p>
          </div>
        </div>
      </div>

      {/* Mass Schedules & Office Hours */}
      <section
        aria-labelledby="schedules-heading"
        className="grid gap-8 lg:grid-cols-3"
      >
        {/* Mass Schedules Liturgical Timetable */}
        <div className="space-y-5 lg:col-span-2">
          <div className="flex items-center gap-2">
            <CalendarDays
              className="h-5 w-5 text-primary"
              aria-hidden="true"
            />
            <h2
              id="schedules-heading"
              className="font-display text-2xl font-bold tracking-tight"
            >
              Official Mass Schedules
            </h2>
          </div>

          <div className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
            {massGroups.map((group) => (
              <div key={group.groupTitle} className="p-5 sm:p-6">
                <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3">
                  <h3 className="font-display text-lg font-bold text-primary">
                    {group.groupTitle}
                  </h3>
                  <span className="text-xs font-medium text-muted-foreground">
                    {group.daysSubtitle}
                  </span>
                </div>

                <ul className="divide-y divide-border/70 border-t border-border/70">
                  {group.slots.map((slot) => (
                    <li
                      key={slot.key}
                      className="-mx-2 flex flex-wrap items-center justify-between gap-3 rounded-md px-2 py-2.5 text-sm transition-colors first:pt-3 last:pb-0 hover:bg-muted/35"
                    >
                      <span className="font-mono text-sm font-bold tabular-nums text-foreground">
                        {slot.timeLabel}
                      </span>
                      <span className="rounded-md bg-secondary px-2.5 py-1 text-xs font-semibold text-secondary-foreground">
                        {slot.label}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        {/* Office Hours, Contact & Upcoming Closed Dates Card */}
        <div className="space-y-5">
          <div className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-primary" aria-hidden="true" />
            <h2 className="font-display text-2xl font-bold tracking-tight">
              Parish Office &amp; Contact
            </h2>
          </div>

          <div className="space-y-4 rounded-lg border border-border bg-card p-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Office Hours
              </p>

              {officeSummary.isFallback ? (
                <>
                  <p className="mt-1 text-base font-semibold text-foreground">
                    {PARISH_INFO.officeHours.daysLabel}
                  </p>
                  <p className="text-sm text-foreground">
                    {PARISH_INFO.officeHours.hoursLabel}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Lunch Break: {PARISH_INFO.officeHours.lunchBreakLabel}
                  </p>
                </>
              ) : (
                <ul className="mt-2 space-y-1.5 text-xs">
                  {officeSummary.rows.map((day) => (
                    <li
                      key={day.day_of_week}
                      className="flex items-center justify-between gap-2 rounded-md px-2 py-1 odd:bg-muted/40"
                    >
                      <span className="font-semibold text-foreground">
                        {day.day_name}
                      </span>
                      {day.is_open ? (
                        <div className="text-right tabular-nums text-muted-foreground">
                          <span className="whitespace-nowrap">
                            {format24hTimeTo12h(day.open_time)} –{" "}
                            {format24hTimeTo12h(day.close_time)}
                          </span>
                          {day.break_start && day.break_end && (
                            <span className="block whitespace-nowrap text-xs text-muted-foreground">
                              Break: {format24hTimeTo12h(day.break_start)}–
                              {format24hTimeTo12h(day.break_end)}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="font-medium text-muted-foreground">
                          Closed
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="space-y-2.5 border-t border-border pt-4 text-sm">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Contact Details
              </p>
              <div className="flex items-center gap-2.5">
                <Phone
                  className="h-4 w-4 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <span>
                  Landline: <strong className="tabular-nums">{PARISH_INFO.contact.landline}</strong>
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <Phone
                  className="h-4 w-4 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <span>
                  Mobile: <strong className="tabular-nums">{PARISH_INFO.contact.mobile}</strong>
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <Mail
                  className="h-4 w-4 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <a
                  href={`mailto:${PARISH_INFO.contact.email}`}
                  className="font-medium text-primary underline-offset-4 hover:underline"
                >
                  {PARISH_INFO.contact.email}
                </a>
              </div>
            </div>
          </div>

          {/* Upcoming Parish Office Closed Dates */}
          <section
            aria-labelledby="closed-dates-heading"
            className={`rounded-lg border p-5 space-y-3 ${
              scheduleData.upcomingClosedDates.length > 0
                ? "border-warning/30 bg-warning/10"
                : "border-border bg-card"
            }`}
          >
            <div className="flex items-center gap-2">
              <CalendarOff
                className={`h-4 w-4 shrink-0 ${
                  scheduleData.upcomingClosedDates.length > 0
                    ? "text-warning"
                    : "text-primary"
                }`}
                aria-hidden="true"
              />
              <h3
                id="closed-dates-heading"
                className="font-display text-base font-bold text-foreground"
              >
                Upcoming Parish Office Closures / Holidays
              </h3>
            </div>

            {scheduleData.upcomingClosedDates.length > 0 ? (
              <ul className="divide-y divide-border/70 rounded-md border border-border bg-card px-3 text-xs text-foreground">
                {scheduleData.upcomingClosedDates.map((item) => (
                  <li
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                  >
                    <span className="font-semibold">
                      {formatReadableDate(item.closed_date)}
                    </span>
                    <span className="text-muted-foreground">{item.reason}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rounded-md border border-dashed border-border bg-muted/35 p-3.5 text-xs leading-relaxed text-muted-foreground">
                No upcoming office closures or holiday advisories are scheduled right now. Our parish office follows regular hours daily — we look forward to serving you!
              </p>
            )}
          </section>
        </div>
      </section>
    </>
  );

  const footer = (
    <SiteFooter channelNote="Public Parish Schedule · No account required" />
  );

  if (inPortal && user) {
    return (
      <PortalShell
        user={user}
        showParishionerNav={true}
        contentClassName="min-w-0 flex-1 space-y-8"
        footer={footer}
      >
        {pageContent}
      </PortalShell>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <Suspense
        fallback={
          <div className="sticky top-0 z-40 h-16 border-b border-border bg-card print:hidden" />
        }
      >
        <PublicHeader user={user} />
      </Suspense>

      <main
        id="main-content"
        tabIndex={-1}
        className="pk-page-settle relative z-0 mx-auto w-full max-w-6xl flex-1 space-y-10 px-4 py-8 focus:outline-none sm:px-6 sm:py-12"
      >
        {pageContent}
      </main>

      {footer}
    </div>
  );
}
