import { redirect } from "next/navigation";
import Link from "next/link";
import { AlertCircle, ArrowLeft } from "lucide-react";
import { PortalShell } from "@/components/portal/portal-shell";
import { MassIntentionForm } from "@/components/services/mass-intention-form";
import { getCurrentHeaderUser } from "@/lib/supabase/auth-user";
import { fetchServiceSettingsMap } from "@/lib/supabase/parish-data";
import { createClient } from "@/lib/supabase/server";
import { addCalendarDaysIso, getManilaTodayIso } from "@/lib/utils/scheduling";

export const dynamic = "force-dynamic";

export default async function MassIntentionServicePage(): Promise<React.ReactElement> {
  const user = await getCurrentHeaderUser();
  if (!user) {
    redirect("/?auth=login&next=/services/mass-intention");
  }

  const supabase = await createClient();
  const [schedulesRes, settingsMap] = await Promise.all([
    supabase
      ? supabase
          .from("mass_schedules")
          .select(
            "id, day_of_week, mass_time, label, language, intention_capacity"
          )
          .eq("is_active", true)
          .order("day_of_week")
          .order("mass_time")
      : Promise.resolve({ data: [] }),
    fetchServiceSettingsMap(),
  ]);

  const setting = settingsMap.get("mass_intention");
  const isAccepting = setting ? setting.is_accepting_requests : true;
  const leadDays = setting?.min_lead_days ?? 2;
  const minDateIso = addCalendarDaysIso(getManilaTodayIso(), leadDays);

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
          Submit intentions at least {leadDays} day
          {leadDays === 1 ? "" : "s"} before your preferred mass date.
          Voluntary stipends/donations are settled at the parish office.
        </p>
      </div>

      {!isAccepting ? (
        <div className="space-y-3 rounded-2xl border border-warning/30 bg-card p-6 shadow-xs">
          <div className="flex items-start gap-3">
            <AlertCircle
              className="mt-0.5 h-5 w-5 shrink-0 text-warning"
              aria-hidden="true"
            />
            <div className="space-y-1">
              <h2 className="text-base font-bold text-foreground">
                Submissions Temporarily Paused
              </h2>
              <p className="text-sm text-muted-foreground">
                Online Mass Intention submissions are currently paused by the
                parish office. Please check back later or visit the parish
                office in person.
              </p>
            </div>
          </div>
          <Link
            href="/services"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-semibold text-primary-foreground shadow-xs hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Return to Services</span>
          </Link>
        </div>
      ) : (
        <MassIntentionForm
          schedules={schedulesRes.data ?? []}
          minDateIso={minDateIso}
          leadDays={leadDays}
        />
      )}
    </PortalShell>
  );
}
