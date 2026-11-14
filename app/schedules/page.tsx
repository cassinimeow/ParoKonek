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
  ShieldCheck,
} from "lucide-react";
import { PortalShell } from "@/components/portal/portal-shell";
import { PublicHeader } from "@/components/public-header";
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

  const fromDashboard = Boolean(user && params.from === "dashboard");
  const backHref = fromDashboard
    ? user?.role === "staff" || user?.role === "admin"
      ? "/staff"
      : "/home"
    : "/";
  const backLabel = fromDashboard ? "Back to Dashboard" : "Back to Home";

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
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <CalendarDays className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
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
        className="grid gap-6 lg:grid-cols-3"
      >
        {/* Mass Schedules */}
        <div className="space-y-4 lg:col-span-2">
          <div className="flex items-center gap-2">
            <CalendarDays
              className="h-5 w-5 text-primary"
              aria-hidden="true"
            />
            <h2
              id="schedules-heading"
              className="text-xl font-bold tracking-tight"
            >
              Official Mass Schedules
            </h2>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            {massGroups.map((group) => (
              <div
                key={group.groupTitle}
                className="rounded-xl border border-border bg-card p-5 shadow-xs"
              >
                <h3 className="font-semibold text-primary">
                  {group.groupTitle}
                </h3>
                <p className="text-xs text-muted-foreground">
                  {group.daysSubtitle}
                </p>

                <ul className="mt-4 space-y-2.5">
                  {group.slots.map((slot) => (
                    <li
                      key={slot.key}
                      className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 rounded-lg bg-muted/70 px-3 py-2 text-sm"
                    >
                      <span className="shrink-0 whitespace-nowrap font-semibold text-foreground">
                        {slot.timeLabel}
                      </span>
                      <span className="max-w-full whitespace-nowrap rounded-md bg-secondary px-2 py-0.5 text-right text-xs font-medium text-secondary-foreground truncate">
                        {slot.label}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          {scheduleData.upcomingClosedDates.length > 0 && (
            <div className="rounded-xl border border-warning/30 bg-warning/10 p-4">
              <div className="flex items-center gap-2 text-sm font-bold text-foreground">
                <CalendarOff
                  className="h-4 w-4 text-warning"
                  aria-hidden="true"
                />
                <span>Upcoming Parish Office Closures / Holidays</span>
              </div>
              <ul className="mt-2.5 space-y-1.5 text-xs text-foreground">
                {scheduleData.upcomingClosedDates.map((item) => (
                  <li
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-card/80 px-3 py-2"
                  >
                    <span className="font-semibold">
                      {formatReadableDate(item.closed_date)}
                    </span>
                    <span className="text-muted-foreground">{item.reason}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* Office Hours & Contact Card */}
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-primary" aria-hidden="true" />
            <h2 className="text-xl font-bold tracking-tight">
              Parish Office &amp; Contact
            </h2>
          </div>

          <div className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-xs">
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
                        <div className="text-right text-muted-foreground">
                          <span className="whitespace-nowrap">
                            {format24hTimeTo12h(day.open_time)} –{" "}
                            {format24hTimeTo12h(day.close_time)}
                          </span>
                          {day.break_start && day.break_end && (
                            <span className="block whitespace-nowrap text-[11px] text-muted-foreground/85">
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
                  Landline: <strong>{PARISH_INFO.contact.landline}</strong>
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <Phone
                  className="h-4 w-4 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <span>
                  Mobile: <strong>{PARISH_INFO.contact.mobile}</strong>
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
        </div>
      </section>
    </>
  );

  const footer = (
    <footer className="border-t border-border bg-card py-6 text-xs text-muted-foreground">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 sm:flex-row sm:px-6">
        <p>
          <strong>{PARISH_INFO.systemName}</strong> — {PARISH_INFO.name}
        </p>
        <p className="inline-flex items-center gap-1.5">
          <ShieldCheck className="h-4 w-4 text-success" aria-hidden="true" />
          <span>Public Parish Schedule · No account required</span>
        </p>
      </div>
    </footer>
  );

  if (fromDashboard && user) {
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
          <div className="h-16 border-b border-border bg-card/90" />
        }
      >
        <PublicHeader user={user} />
      </Suspense>

      <main className="mx-auto w-full max-w-6xl flex-1 space-y-10 px-4 py-8 sm:px-6 sm:py-12">
        {pageContent}
      </main>

      {footer}
    </div>
  );
}
