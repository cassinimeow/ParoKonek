import { redirect } from "next/navigation";
import Link from "next/link";
import { FileCheck2, QrCode, ArrowRight, CheckCircle2, AlertCircle } from "lucide-react";
import { PortalShell } from "@/components/portal/portal-shell";
import { getCurrentHeaderUser } from "@/lib/supabase/auth-user";
import { createClient } from "@/lib/supabase/server";
import { SERVICES_OVERVIEW } from "@/lib/constants/parish";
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

  return (
    <PortalShell user={user} contentClassName="min-w-0 flex-1 space-y-6">
      <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight">Parish Services</h1>
          <p className="text-sm text-muted-foreground">
            Choose a service below. You may have at most one active request per service type at a time.
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          {SERVICES_OVERVIEW.map((service) => {
            const active = activeByType.get(service.serviceType);
            const liveSetting = settingsMap.get(service.serviceType);
            const isAccepting = liveSetting ? liveSetting.is_accepting_requests : true;
            const liveTitle = liveSetting?.display_name ?? service.title;
            const liveTurnaround = liveSetting
              ? service.serviceType === "baptismal_cert"
                ? `${liveSetting.processing_working_days} working day${
                    liveSetting.processing_working_days === 1 ? "" : "s"
                  } after approval`
                : `${liveSetting.min_lead_days} day${
                    liveSetting.min_lead_days === 1 ? "" : "s"
                  } before Mass`
              : service.turnaround;
            const href =
              service.serviceType === "baptismal_cert"
                ? "/services/baptismal"
                : "/services/mass-intention";

            return (
              <article
                key={service.serviceType}
                className="flex flex-col justify-between space-y-5 rounded-xl border border-border bg-card p-6 shadow-xs"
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
                        ? "Certificate Request"
                        : "Mass Intention"}
                    </span>
                    <span className="text-xs text-muted-foreground">{liveTurnaround}</span>
                  </div>

                  <h2 className="text-xl font-bold">{liveTitle}</h2>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {service.summary}
                  </p>

                  <ul className="space-y-1.5 pt-1 text-sm">
                    {service.requirements.map((req) => (
                      <li key={req} className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                        <span>{req}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {active ? (
                  <div className="space-y-2 rounded-lg border border-warning/40 bg-warning/10 p-3.5">
                    <div className="flex items-center gap-2 text-xs font-semibold text-warning">
                      <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Active Request: {active.reference_no}</span>
                    </div>
                    <Link
                      href="/ticket"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                    >
                      <span>View status on My Ticket</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                ) : !isAccepting ? (
                  <div className="rounded-lg border border-border bg-muted/50 p-3.5 text-xs text-muted-foreground">
                    <p className="font-semibold text-foreground">
                      Temporarily Paused by Parish Office
                    </p>
                    <p className="mt-0.5">
                      Online submissions for this service are currently paused.
                      Please check back soon or visit the parish office directly.
                    </p>
                  </div>
                ) : (
                  <Link
                    href={href}
                    className="inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-xs transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    <span>Start {liveTitle}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                )}
              </article>
            );
          })}
      </div>
    </PortalShell>
  );
}

