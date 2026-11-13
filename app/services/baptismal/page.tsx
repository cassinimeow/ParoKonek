import { redirect } from "next/navigation";
import Link from "next/link";
import { AlertCircle, ArrowLeft } from "lucide-react";
import { PortalShell } from "@/components/portal/portal-shell";
import { BaptismalForm } from "@/components/services/baptismal-form";
import { getCurrentHeaderUser } from "@/lib/supabase/auth-user";
import { fetchServiceSettingsMap } from "@/lib/supabase/parish-data";

export const dynamic = "force-dynamic";

export default async function BaptismalServicePage(): Promise<React.ReactElement> {
  const user = await getCurrentHeaderUser();
  if (!user) {
    redirect("/?auth=login&next=/services/baptismal");
  }

  const settingsMap = await fetchServiceSettingsMap();
  const setting = settingsMap.get("baptismal_cert");
  const isAccepting = setting ? setting.is_accepting_requests : true;
  const workingDays = setting?.processing_working_days ?? 3;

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
          {setting?.display_name ?? "Baptismal Certificate Request"}
        </h1>
        <p className="text-sm text-muted-foreground">
          Released at least {workingDays} working day
          {workingDays === 1 ? "" : "s"} after staff approval. Fees are settled
          at the parish office upon claiming.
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
                Online requests for Baptismal Certificates are currently paused
                by the parish office. Please try again later or visit the parish
                office during regular office hours.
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
        <BaptismalForm />
      )}
    </PortalShell>
  );
}
