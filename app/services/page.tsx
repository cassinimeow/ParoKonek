import { redirect } from "next/navigation";
import { PortalShell } from "@/components/portal/portal-shell";
import {
  ServicesHubClient,
  type EnrichedParishServiceCard,
} from "@/components/services/services-hub-client";
import { getCurrentHeaderUser } from "@/lib/supabase/auth-user";
import { createClient } from "@/lib/supabase/server";
import { ALL_PARISH_SERVICES } from "@/lib/constants/parish";
import { fetchServiceSettingsMap } from "@/lib/supabase/parish-data";

export const dynamic = "force-dynamic";

export default async function ServicesPage(): Promise<React.ReactElement> {
  const user = await getCurrentHeaderUser();
  if (!user) {
    redirect("/?auth=login&next=/services");
  }

  const supabase = await createClient();
  const [activeRequestsRes, settingsMap] = await Promise.all([
    supabase
      ? supabase
          .from("service_requests")
          .select("service_type, reference_no, status")
          .eq("user_id", user.id)
          .in("status", ["pending", "under_review", "returned", "approved"])
          .is("archived_at", null)
      : Promise.resolve({ data: [] }),
    fetchServiceSettingsMap(),
  ]);

  const activeByType = new Map(
    (activeRequestsRes.data ?? []).map((r) => [r.service_type, r])
  );

  const enrichedServices: EnrichedParishServiceCard[] = ALL_PARISH_SERVICES.map(
    (service) => {
      const active = activeByType.get(service.serviceType);
      const liveSetting = settingsMap.get(service.serviceType);
      const isAccepting = liveSetting ? liveSetting.is_accepting_requests : true;
      const liveTitle = liveSetting?.display_name ?? service.title;
      const liveTurnaround = liveSetting
        ? service.category === "certificate"
          ? `${liveSetting.processing_working_days} working day${
              liveSetting.processing_working_days === 1 ? "" : "s"
            } after approval`
          : `${liveSetting.min_lead_days} day${
              liveSetting.min_lead_days === 1 ? "" : "s"
            } before Mass`
        : service.turnaround;

      return {
        serviceType: service.serviceType,
        href: service.href,
        title: liveTitle,
        shortLabel: service.shortLabel,
        category: service.category,
        tier: service.tier,
        summary: service.summary,
        turnaround: liveTurnaround,
        requirements: service.requirements,
        isAccepting,
        activeRequest: active
          ? {
              referenceNo: active.reference_no,
              status: active.status,
            }
          : null,
      };
    }
  );

  return (
    <PortalShell user={user} contentClassName="min-w-0 flex-1 space-y-6">
      <div className="space-y-1 border-b border-border pb-4">
        <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
          Parish Services
        </h1>
        <p className="text-sm text-muted-foreground sm:text-base">
          Choose a parish certificate or service below. You may have at most one
          active request per service type at a time.
        </p>
      </div>

      <ServicesHubClient services={enrichedServices} />
    </PortalShell>
  );
}
