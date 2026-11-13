import { Suspense } from "react";
import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PublicHeader } from "@/components/public-header";
import { ParishionerNav } from "@/components/parishioner-nav";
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
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <Suspense fallback={<div className="h-16 border-b border-border bg-card/90" />}>
        <PublicHeader user={user} />
      </Suspense>
      <ParishionerNav />

      <main className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-4 py-8 sm:px-6 sm:py-10">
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
      </main>
    </div>
  );
}

