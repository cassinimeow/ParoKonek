import {
  Church,
  Clock,
  CalendarDays,
  Phone,
  Mail,
  ShieldCheck,
  Database,
  CheckCircle2,
  AlertCircle,
  FileCheck2,
  QrCode,
  Megaphone,
} from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import {
  PARISH_INFO,
  DEFAULT_MASS_SCHEDULE_GROUPS,
  SERVICES_OVERVIEW,
} from "@/lib/constants/parish";
import { createClient } from "@/lib/supabase/server";

interface LiveFoundationSummary {
  connected: boolean;
  errorMessage: string | null;
  massSlotsCount: number;
  officeDaysCount: number;
  announcements: {
    id: string;
    title: string;
    body: string;
    published_at: string | null;
  }[];
}

async function fetchFoundationSummary(): Promise<LiveFoundationSummary> {
  const supabase = await createClient();
  if (!supabase) {
    return {
      connected: false,
      errorMessage:
        "Supabase credentials are not configured in .env.local yet.",
      massSlotsCount: 0,
      officeDaysCount: 0,
      announcements: [],
    };
  }

  const [massRes, officeRes, annRes] = await Promise.all([
    supabase
      .from("mass_schedules")
      .select("id", { count: "exact", head: true })
      .eq("is_active", true),
    supabase
      .from("office_hours")
      .select("day_of_week", { count: "exact", head: true })
      .eq("is_open", true),
    supabase
      .from("announcements")
      .select("id, title, body, published_at")
      .eq("is_published", true)
      .order("published_at", { ascending: false })
      .limit(3),
  ]);

  const firstError =
    massRes.error?.message ??
    officeRes.error?.message ??
    annRes.error?.message ??
    null;

  return {
    connected: firstError === null,
    errorMessage: firstError,
    massSlotsCount: massRes.count ?? 0,
    officeDaysCount: officeRes.count ?? 0,
    announcements: annRes.data ?? [],
  };
}

export default async function HomePage(): Promise<React.ReactElement> {
  const summary = await fetchFoundationSummary();

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      {/* Top Header */}
      <header className="sticky top-0 z-30 border-b border-border bg-card/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs">
              <Church className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-lg font-bold tracking-tight text-primary">
                  {PARISH_INFO.systemName}
                </span>
                <span className="rounded-full bg-gold px-2.5 py-0.5 text-xs font-semibold text-gold-foreground">
                  Phase 1 · Foundation
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                {PARISH_INFO.name}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <ThemeToggle />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-6xl flex-1 space-y-10 px-4 py-8 sm:px-6 sm:py-12">
        {/* Hero Welcome Banner */}
        <section className="rounded-xl border border-border bg-card p-6 shadow-xs sm:p-8">
          <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
            <div className="space-y-2.5 max-w-2xl">
              <p className="text-sm font-semibold uppercase tracking-wider text-primary">
                {PARISH_INFO.greeting}
              </p>
              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                {PARISH_INFO.name}
              </h1>
              <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
                {PARISH_INFO.tagline}. Request Baptismal Certificates or submit
                Mass Intentions online, upload requirements ahead of your visit,
                and claim at the parish office using a single-use QR ticket.
              </p>
            </div>

            {/* Supabase Live Database Status Badge */}
            <div className="shrink-0 rounded-lg border border-border bg-muted/60 p-4 md:w-80">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                <Database className="h-4 w-4 text-primary" aria-hidden="true" />
                <span>Supabase Live Status</span>
              </div>
              {summary.connected ? (
                <div className="mt-2 space-y-1.5">
                  <div className="flex items-center gap-2 text-sm font-semibold text-success">
                    <CheckCircle2
                      className="h-4 w-4 shrink-0"
                      aria-hidden="true"
                    />
                    <span>Connected &amp; RLS Active</span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Live database synced: {summary.massSlotsCount} weekly mass
                    slots, {summary.officeDaysCount} open office days, and{" "}
                    {summary.announcements.length} published announcements.
                  </p>
                </div>
              ) : (
                <div className="mt-2 flex items-start gap-2 text-xs text-muted-foreground">
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0 text-warning"
                    aria-hidden="true"
                  />
                  <span>{summary.errorMessage}</span>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Parish Services Overview */}
        <section aria-labelledby="services-heading" className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2
                id="services-heading"
                className="text-lg font-bold tracking-tight sm:text-xl"
              >
                Available Parish Services (v1 Scope)
              </h2>
              <p className="text-sm text-muted-foreground">
                Online submission &amp; document verification with on-site QR
                ticket claiming
              </p>
            </div>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            {SERVICES_OVERVIEW.map((service) => (
              <article
                key={service.serviceType}
                className="flex flex-col justify-between rounded-xl border border-border bg-card p-6 shadow-xs"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-md bg-secondary px-2.5 py-1 text-xs font-semibold text-secondary-foreground">
                      {service.serviceType === "baptismal_cert" ? (
                        <FileCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {service.serviceType === "baptismal_cert"
                        ? "Certificate Service"
                        : "Liturgical Intention"}
                    </span>
                    <span className="text-xs font-medium text-muted-foreground">
                      {service.turnaround}
                    </span>
                  </div>

                  <h3 className="text-lg font-semibold text-card-foreground">
                    {service.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {service.summary}
                  </p>

                  <div className="pt-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Requirements
                    </p>
                    <ul className="mt-2 space-y-1.5 text-sm text-card-foreground">
                      {service.requirements.map((req) => (
                        <li key={req} className="flex items-start gap-2">
                          <span
                            className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary"
                            aria-hidden="true"
                          />
                          <span>{req}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* Mass Schedules & Office Hours */}
        <section
          aria-labelledby="schedules-heading"
          className="grid gap-6 lg:grid-cols-3"
        >
          {/* Mass Schedules (2 columns on desktop) */}
          <div className="space-y-4 lg:col-span-2">
            <div className="flex items-center gap-2">
              <CalendarDays
                className="h-5 w-5 text-primary"
                aria-hidden="true"
              />
              <h2
                id="schedules-heading"
                className="text-lg font-bold tracking-tight sm:text-xl"
              >
                Official Mass Schedules
              </h2>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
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
                        className="flex items-center justify-between rounded-lg bg-muted/70 px-3 py-2 text-sm"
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
              <h2 className="text-lg font-bold tracking-tight sm:text-xl">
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

        {/* Live Announcements from Supabase */}
        <section aria-labelledby="announcements-heading" className="space-y-4">
          <div className="flex items-center gap-2">
            <Megaphone className="h-5 w-5 text-primary" aria-hidden="true" />
            <h2
              id="announcements-heading"
              className="text-lg font-bold tracking-tight sm:text-xl"
            >
              Parish Announcements (Live from Supabase)
            </h2>
          </div>

          {summary.announcements.length > 0 ? (
            <div className="grid gap-4 md:grid-cols-2">
              {summary.announcements.map((item) => (
                <article
                  key={item.id}
                  className="rounded-xl border border-border bg-card p-5 shadow-xs space-y-2"
                >
                  <h3 className="font-semibold text-card-foreground">
                    {item.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {item.body}
                  </p>
                </article>
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">
              No published announcements yet.
            </div>
          )}
        </section>

        {/* Design Tokens & Foundation Verification */}
        <section
          aria-labelledby="tokens-heading"
          className="rounded-xl border border-border bg-card p-6 shadow-xs space-y-4"
        >
          <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2
                id="tokens-heading"
                className="text-base font-bold tracking-tight"
              >
                Maroon &amp; Gold Semantic Design Tokens (WCAG AA Verified)
              </h2>
              <p className="text-xs text-muted-foreground">
                Toggle Light / Dark mode in the header to inspect contrast across
                all surface and status tokens
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <ShieldCheck className="h-4 w-4 text-success" aria-hidden="true" />
              RA 10173 &amp; RLS Active
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
            <div className="rounded-lg bg-primary p-3 text-xs font-semibold text-primary-foreground">
              Primary (Maroon)
            </div>
            <div className="rounded-lg bg-gold p-3 text-xs font-semibold text-gold-foreground">
              Gold Accent
            </div>
            <div className="rounded-lg bg-secondary p-3 text-xs font-semibold text-secondary-foreground">
              Secondary
            </div>
            <div className="rounded-lg bg-accent p-3 text-xs font-semibold text-accent-foreground">
              Accent Surface
            </div>
            <div className="rounded-lg bg-success p-3 text-xs font-semibold text-success-foreground">
              Success
            </div>
            <div className="rounded-lg bg-warning p-3 text-xs font-semibold text-warning-foreground">
              Warning
            </div>
            <div className="rounded-lg bg-info p-3 text-xs font-semibold text-info-foreground">
              Info
            </div>
            <div className="rounded-lg bg-destructive p-3 text-xs font-semibold text-destructive-foreground">
              Destructive
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-border bg-card py-6 text-xs text-muted-foreground">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 sm:flex-row sm:px-6">
          <p>
            <strong>{PARISH_INFO.systemName}</strong> — {PARISH_INFO.name}
          </p>
          <p>
            Capstone Project · Polytechnic University of the Philippines – Manila
          </p>
        </div>
      </footer>
    </div>
  );
}
