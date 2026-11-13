import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PortalShell } from "@/components/portal/portal-shell";
import { MassIntentionForm } from "@/components/services/mass-intention-form";
import { getCurrentHeaderUser } from "@/lib/supabase/auth-user";
import { createClient } from "@/lib/supabase/server";

export default async function MassIntentionServicePage(): Promise<React.ReactElement> {
  const user = await getCurrentHeaderUser();
  if (!user) {
    redirect("/?auth=login&next=/services/mass-intention");
  }

  const supabase = await createClient();
  const { data: schedules } = supabase
    ? await supabase
        .from("mass_schedules")
        .select("id, day_of_week, mass_time, label, language, intention_capacity")
        .eq("is_active", true)
        .order("day_of_week")
        .order("mass_time")
    : { data: [] };

  // Minimum 2 days ahead in local YYYY-MM-DD
  const minDate = new Date();
  minDate.setDate(minDate.getDate() + 2);
  const minDateIso = minDate.toISOString().split("T")[0];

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
        <h1 className="text-2xl font-bold tracking-tight">Mass Intention</h1>
        <p className="text-sm text-muted-foreground">
          Submit intentions at least 2 days before your preferred mass date. Voluntary stipends/donations are settled at the parish office.
        </p>
      </div>

      <MassIntentionForm schedules={schedules ?? []} minDateIso={minDateIso} />
    </PortalShell>
  );
}

