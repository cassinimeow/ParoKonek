import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowLeft,
  CalendarDays,
  Clock,
  Phone,
  Mail,
  ShieldCheck,
} from "lucide-react";
import { PublicHeader } from "@/components/public-header";
import { PortalShell } from "@/components/portal/portal-shell";
import {
  PARISH_INFO,
  DEFAULT_MASS_SCHEDULE_GROUPS,
} from "@/lib/constants/parish";
import { getCurrentHeaderUser } from "@/lib/supabase/auth-user";

export const metadata: Metadata = {
  title: `Mass & Office Schedules — ${PARISH_INFO.systemName}`,
  description: `Official Mass schedules, parish office hours, and contact information for ${PARISH_INFO.name}.`,
};

export default async function SchedulesPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string }>;
}): Promise<React.ReactElement> {
  const [user, params] = await Promise.all([
    getCurrentHeaderUser(),
    searchParams,
  ]);

  const fromDashboard = Boolean(user && params.from === "dashboard");
  const backHref = fromDashboard
    ? user?.role === "staff" || user?.role === "admin"
      ? "/staff"
      : "/home"
    : "/";
  const backLabel = fromDashboard ? "Back to Dashboard" : "Back to Home";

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
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary text-primary-foreground">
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
        className={`grid gap-6 ${fromDashboard ? "xl:grid-cols-3" : "lg:grid-cols-3"}`}
      >
        {/* Mass Schedules */}
        <div
          className={`space-y-4 ${fromDashboard ? "xl:col-span-2" : "lg:col-span-2"}`}
        >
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

          <div
            className={`grid gap-4 ${
              fromDashboard ? "sm:grid-cols-2 xl:grid-cols-3" : "sm:grid-cols-3"
            }`}
          >
            {DEFAULT_MASS_SCHEDULE_GROUPS.map((group) => (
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
                      key={`${group.groupTitle}-${slot.timeLabel}`}
                      className="flex items-center justify-between gap-2 rounded-lg bg-muted/70 px-3 py-2 text-sm"
                    >
                      <span className="font-semibold text-foreground">
                        {slot.timeLabel}
                      </span>
                      <span className="rounded-md bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground">
                        {slot.label}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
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
              <p className="mt-1 text-base font-semibold text-foreground">
                {PARISH_INFO.officeHours.daysLabel}
              </p>
              <p className="text-sm text-foreground">
                {PARISH_INFO.officeHours.hoursLabel}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Lunch Break: {PARISH_INFO.officeHours.lunchBreakLabel}
              </p>
            </div>

            <div className="border-t border-border pt-4 space-y-2.5 text-sm">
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
        showParishionerNav={user.role !== "staff" && user.role !== "admin"}
        contentClassName="min-w-0 flex-1 space-y-8"
        footer={footer}
      >
        {pageContent}
      </PortalShell>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <Suspense fallback={<div className="h-16 border-b border-border bg-card/90" />}>
        <PublicHeader user={user} />
      </Suspense>

      <main className="mx-auto w-full max-w-6xl flex-1 space-y-10 px-4 py-8 sm:px-6 sm:py-12">
        {pageContent}
      </main>

      {footer}
    </div>
  );
}

