import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PortalShell } from "@/components/portal/portal-shell";
import { BaptismalForm } from "@/components/services/baptismal-form";
import { ServiceBlockedNotice } from "@/components/services/service-blocked-notice";
import { getCurrentHeaderUser } from "@/lib/supabase/auth-user";
import {
  fetchActiveUserRequestForService,
  fetchServiceSettingsMap,
} from "@/lib/supabase/parish-data";

export const dynamic = "force-dynamic";

export default async function BaptismalServicePage(): Promise<React.ReactElement> {
  const user = await getCurrentHeaderUser();
  if (!user) {
    redirect("/?auth=login&next=/services/baptismal");
  }

  const [settingsMap, activeRequest] = await Promise.all([
    fetchServiceSettingsMap(),
    fetchActiveUserRequestForService(user.id, "baptismal_cert"),
  ]);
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
        <ServiceBlockedNotice
          variant="paused"
          title="Submissions Temporarily Paused"
          description="Online requests for Baptismal Certificates are currently paused by the parish office. Please try again later or visit the parish office during regular office hours."
        />
      ) : activeRequest ? (
        <ServiceBlockedNotice
          variant="active_request"
          title="Active Baptismal Request In Progress"
          description="You already have an open Baptismal Certificate request. You can track its status, upload replacement documents if returned, or cancel it while Pending."
          referenceNo={activeRequest.reference_no}
          status={activeRequest.status}
        />
      ) : (
        <BaptismalForm />
      )}
    </PortalShell>
  );
}
