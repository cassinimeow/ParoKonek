import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PortalShell } from "@/components/portal/portal-shell";
import { CertificateRequestForm } from "@/components/services/certificate-request-form";
import { ServiceBlockedNotice } from "@/components/services/service-blocked-notice";
import { getParishServiceBySlug } from "@/lib/constants/parish";
import { getCurrentHeaderUser } from "@/lib/supabase/auth-user";
import {
  fetchActiveUserRequestForService,
  fetchServiceSettingsMap,
} from "@/lib/supabase/parish-data";

export const dynamic = "force-dynamic";

interface ServiceSlugPageProps {
  params: Promise<{ slug: string }>;
}

export default async function CertificateServiceSlugPage({
  params,
}: ServiceSlugPageProps): Promise<React.ReactElement> {
  const { slug } = await params;
  const service = getParishServiceBySlug(slug);

  if (!service || service.serviceType === "mass_intention") {
    notFound();
  }

  const user = await getCurrentHeaderUser();
  if (!user) {
    redirect(`/?auth=login&next=${encodeURIComponent(service.href)}`);
  }

  const [settingsMap, activeRequest] = await Promise.all([
    fetchServiceSettingsMap(),
    fetchActiveUserRequestForService(user.id, service.serviceType),
  ]);

  const setting = settingsMap.get(service.serviceType);
  const isAccepting = setting ? setting.is_accepting_requests : true;
  const workingDays = setting?.processing_working_days ?? 3;
  const displayTitle = setting?.display_name ?? service.title;

  return (
    <PortalShell
      user={user}
      contentClassName="min-w-0 w-full flex-1 max-w-3xl mx-auto space-y-6"
    >
      <div className="space-y-2">
        <Link
          href="/services"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to Services</span>
        </Link>
        <h1 className="text-2xl font-bold tracking-tight">{displayTitle}</h1>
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
          description={`Online requests for ${displayTitle} are currently paused by the parish office. Please try again later or visit the parish office during regular office hours.`}
        />
      ) : activeRequest ? (
        <ServiceBlockedNotice
          variant="active_request"
          title={`Active ${service.shortLabel} In Progress`}
          description={`You already have an open ${service.shortLabel} request. You can track its status, upload replacement documents if returned, or cancel it while Pending.`}
          referenceNo={activeRequest.reference_no}
          status={activeRequest.status}
        />
      ) : (
        <CertificateRequestForm
          serviceType={service.serviceType}
          displayName={service.shortLabel}
        />
      )}
    </PortalShell>
  );
}
