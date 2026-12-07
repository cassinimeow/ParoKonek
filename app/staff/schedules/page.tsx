import * as React from "react";
import Link from "next/link";
import { AlertCircle, CalendarCog, ExternalLink } from "lucide-react";
import { PortalShell } from "@/components/portal/portal-shell";
import { AdminRequiredNotice } from "@/components/staff/admin-required-notice";
import { SchedulesManager } from "@/components/staff/schedules-manager";
import { ALL_PARISH_SERVICES } from "@/lib/constants/parish";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { requireStaffPageUser } from "@/lib/supabase/staff-queries";
import { isAdminRole } from "@/lib/utils/roles";
import { getManilaTodayIso } from "@/lib/utils/scheduling";

export const dynamic = "force-dynamic";

export default async function StaffSchedulesPage(): Promise<React.ReactElement> {
  const user = await requireStaffPageUser("/staff/schedules");

  if (!isAdminRole(user.role)) {
    return (
      <PortalShell user={user} contentClassName="min-w-0 w-full flex-1 space-y-6">
        <AdminRequiredNotice
          areaName="Schedules & Office Settings"
          description="Mass schedules, parish office hours, holiday closures, and service processing rules affect all parishioners and are restricted to Parish Administrators."
        />
      </PortalShell>
    );
  }

  const supabase = await createClient();
  if (!supabase) {
    return (
      <PortalShell user={user} contentClassName="min-w-0 w-full flex-1 space-y-6">
        <div className="rounded-2xl border border-destructive/30 bg-destructive/10 p-6 text-sm text-destructive">
          <AlertCircle className="mr-2 inline h-4 w-4" aria-hidden="true" />
          Database connection is not configured.
        </div>
      </PortalShell>
    );
  }

  const [massRes, hoursRes, closedRes, settingsRes] = await Promise.all([
    supabase
      .from("mass_schedules")
      .select("*")
      .order("day_of_week")
      .order("mass_time"),
    supabase.from("office_hours").select("*").order("day_of_week"),
    supabase
      .from("closed_dates")
      .select("*")
      .order("closed_date", { ascending: false }),
    supabase.from("service_settings").select("*").order("service_type"),
  ]);

  const serviceOrder = new Map<string, number>(
    ALL_PARISH_SERVICES.map((item, idx) => [item.serviceType, idx])
  );
  const orderedServiceSettings = [...(settingsRes.data ?? [])].sort(
    (a, b) =>
      (serviceOrder.get(a.service_type) ?? 99) -
      (serviceOrder.get(b.service_type) ?? 99)
  );

  const serviceRoleConfigured = Boolean(createAdminClient());
  const todayIso = getManilaTodayIso();

  return (
    <PortalShell user={user} contentClassName="min-w-0 w-full flex-1 space-y-6">
      <div className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-6 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-primary">
            <CalendarCog className="h-3.5 w-3.5" aria-hidden="true" />
            Administration
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Schedules &amp; Office Settings
          </h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Configure parish certificate and mass intention rules, weekly mass
            time slots, parish office hours, and upcoming holiday closures.
          </p>
        </div>

        <Link
          href="/schedules?from=dashboard"
          className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg border border-border bg-background px-4 text-sm font-semibold text-foreground shadow-xs transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ExternalLink className="h-4 w-4 text-primary" aria-hidden="true" />
          <span>Preview Public Schedules</span>
        </Link>
      </div>

      {massRes.error ||
      hoursRes.error ||
      closedRes.error ||
      settingsRes.error ? (
        <div className="rounded-2xl border border-destructive/30 bg-destructive/10 p-6 text-sm text-destructive">
          <AlertCircle className="mr-2 inline h-4 w-4" aria-hidden="true" />
          Could not load schedule configuration from the database.
        </div>
      ) : (
        <SchedulesManager
          initialMassSchedules={massRes.data ?? []}
          initialOfficeHours={hoursRes.data ?? []}
          initialClosedDates={closedRes.data ?? []}
          initialServiceSettings={orderedServiceSettings}
          serviceRoleConfigured={serviceRoleConfigured}
          todayIso={todayIso}
        />
      )}
    </PortalShell>
  );
}
