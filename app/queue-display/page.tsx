import * as React from "react";
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Monitor, ShieldAlert } from "lucide-react";
import {
  QueueDisplayBoard,
  type PublicQueueDisplayEntry,
} from "@/components/kiosk/queue-display-board";
import { PublicHeader } from "@/components/public-header";
import { RealtimeRefreshSync } from "@/components/realtime/realtime-refresh-sync";
import { SiteFooter } from "@/components/site-footer";
import { PARISH_INFO } from "@/lib/constants/parish";
import { getCurrentHeaderUser } from "@/lib/supabase/auth-user";
import { createClient } from "@/lib/supabase/server";
import {
  getActiveKioskDeviceFromCookies,
  isRequestHostAllowedForKiosk,
} from "@/lib/utils/kiosk-device";
import { formatReadableDate, getManilaTodayIso } from "@/lib/utils/scheduling";

export const dynamic = "force-dynamic";

export default async function QueueDisplayPage(): Promise<React.ReactElement> {
  if (!(await isRequestHostAllowedForKiosk())) {
    notFound();
  }

  const [device, user] = await Promise.all([
    getActiveKioskDeviceFromCookies("tv"),
    getCurrentHeaderUser(),
  ]);

  const isStaff = user?.role === "staff" || user?.role === "admin";
  if (!device && !isStaff) {
    return (
      <div className="flex min-h-screen flex-col bg-background text-foreground">
        <Suspense
          fallback={<div className="h-16 border-b border-border bg-card/90" />}
        >
          <PublicHeader user={user} />
        </Suspense>

        <main className="mx-auto flex w-full max-w-2xl flex-1 items-center px-4 py-12 sm:px-6">
          <section
            aria-labelledby="tv-locked-heading"
            className="w-full space-y-5 rounded-2xl border border-border bg-card p-6 text-center shadow-xs sm:p-10"
          >
            <div className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-secondary text-primary">
              <Monitor className="h-7 w-7" aria-hidden="true" />
            </div>

            <div className="space-y-2">
              <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-primary">
                <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                Parish Office Display Only
              </p>
              <h1
                id="tv-locked-heading"
                className="text-2xl font-bold tracking-tight text-foreground"
              >
                Parish Office TV Display Only
              </h1>
              <p className="text-sm leading-relaxed text-muted-foreground">
                The live office queue board is reserved for the parish counter
                monitor and authorized{" "}
                <strong>{PARISH_INFO.name}</strong> staff members.
              </p>
            </div>

            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <Link
                href="/?auth=login&next=/queue-display"
                className="inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-xs hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                Parish Staff Sign In
              </Link>
              <Link
                href="/"
                className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-border bg-background px-5 py-2.5 text-sm font-semibold text-foreground hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>Return to ParoKonek Home</span>
              </Link>
            </div>
          </section>
        </main>

        <SiteFooter />
      </div>
    );
  }

  const supabase = await createClient();
  const todayIso = getManilaTodayIso();
  let entries: PublicQueueDisplayEntry[] = [];

  if (supabase) {
    // Queries ONLY non-PII mirror table `queue_display_entries`
    const { data } = await supabase
      .from("queue_display_entries")
      .select(
        "request_id, queue_number, queue_seq, service_type, request_status, queue_status, called_at"
      )
      .eq("queue_date", todayIso)
      .order("queue_seq", { ascending: true });

    entries = (data ?? []).map((row) => ({
      requestId: row.request_id,
      queueNumber: row.queue_number,
      queueSeq: row.queue_seq,
      serviceType: row.service_type,
      requestStatus: row.request_status,
      queueStatus: row.queue_status,
      calledAt: row.called_at,
    }));
  }

  return (
    <>
      <RealtimeRefreshSync userId={null} userRole={null} />
      <QueueDisplayBoard
        entries={entries}
        todayReadable={formatReadableDate(todayIso)}
        officeHoursSummary={`${PARISH_INFO.officeHours.daysLabel}, ${PARISH_INFO.officeHours.hoursLabel} (Lunch Break: ${PARISH_INFO.officeHours.lunchBreakLabel})`}
        isLockedTvMode={Boolean(device)}
        canOpenKiosk={device?.mode === "kiosk" || isStaff}
      />
    </>
  );
}
