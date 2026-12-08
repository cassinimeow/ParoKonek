import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PortalShell } from "@/components/portal/portal-shell";
import { MassIntentionForm } from "@/components/services/mass-intention-form";
import { ServiceBlockedNotice } from "@/components/services/service-blocked-notice";
import { getCurrentHeaderUser } from "@/lib/supabase/auth-user";
import {
  fetchActiveUserRequestForService,
  fetchServiceSettingsMap,
} from "@/lib/supabase/parish-data";
import { createClient } from "@/lib/supabase/server";
import { addCalendarDaysIso, getManilaTodayIso } from "@/lib/utils/scheduling";

export const dynamic = "force-dynamic";

export default async function MassIntentionServicePage(): Promise<React.ReactElement> {
  const user = await getCurrentHeaderUser();
  if (!user) {
    redirect("/?auth=login&next=/services/mass-intention");
  }

  const supabase = await createClient();
  const todayIso = getManilaTodayIso();
  const [schedulesRes, closedRes, settingsMap, activeRequest] =
    await Promise.all([
      supabase
        ? supabase
            .from("mass_schedules")
            .select(
              "id, day_of_week, mass_time, label, language, intention_capacity"
            )
            .eq("is_active", true)
            .is("archived_at", null)
            .order("day_of_week")
            .order("mass_time")
        : Promise.resolve({ data: [] }),
      supabase
        ? supabase
            .from("closed_dates")
            .select("closed_date, reason")
            .gte("closed_date", todayIso)
            .order("closed_date")
        : Promise.resolve({ data: [] }),
      fetchServiceSettingsMap(),
      fetchActiveUserRequestForService(user.id, "mass_intention"),
    ]);

  const setting = settingsMap.get("mass_intention");
  const isAccepting = setting ? setting.is_accepting_requests : true;
  const leadDays = setting?.min_lead_days ?? 2;
  const minDateIso = addCalendarDaysIso(todayIso, leadDays);
  const closedDatesMap: Record<string, string> = {};
  for (const row of closedRes.data ?? []) {
    closedDatesMap[row.closed_date] = row.reason;
  }

  return (
    <PortalShell user={user} contentClassName="min-w-0 w-full flex-1 max-w-3xl mx-auto space-y-6">
      <div className="space-y-2">
        <Link
          href="/services"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to Services</span>
        </Link>
        <h1 className="text-2xl font-bold tracking-tight">
          {setting?.display_name ?? "Mass Intention"}
        </h1>
        <p className="text-sm text-muted-foreground">
          Submit one or multiple Mass intentions (up to 10 per submission) at
          least {leadDays} day{leadDays === 1 ? "" : "s"} before each preferred
          Mass date. Each intention can have its own date and Mass schedule.
          Voluntary stipends/donations are settled at the parish office.
        </p>
      </div>

      {!isAccepting ? (
        <ServiceBlockedNotice
          variant="paused"
          title="Submissions Temporarily Paused"
          description="Online Mass Intention submissions are currently paused by the parish office. Please check back later or visit the parish office in person."
        />
      ) : activeRequest ? (
        <ServiceBlockedNotice
          variant="active_request"
          title="Active Mass Intention In Progress"
          description="You already have an open Mass Intention request. You can track its status on your ticket page or cancel it while Pending."
          referenceNo={activeRequest.reference_no}
          status={activeRequest.status}
        />
      ) : (
        <MassIntentionForm
          schedules={schedulesRes.data ?? []}
          minDateIso={minDateIso}
          leadDays={leadDays}
          closedDatesMap={closedDatesMap}
        />
      )}
    </PortalShell>
  );
}
