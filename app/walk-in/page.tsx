import * as React from "react";
import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Accessibility, ArrowLeft, LockKeyhole } from "lucide-react";
import {
  WalkInKioskWizard,
  type KioskServiceOption,
} from "@/components/kiosk/walk-in-kiosk-wizard";
import { PublicHeader } from "@/components/public-header";
import { SiteFooter } from "@/components/site-footer";
import { ThemeToggle } from "@/components/theme-toggle";
import { ALL_PARISH_SERVICES, PARISH_INFO } from "@/lib/constants/parish";
import { getCurrentHeaderUser } from "@/lib/supabase/auth-user";
import {
  fetchPublicParishScheduleData,
  fetchServiceSettingsMap,
} from "@/lib/supabase/parish-data";
import {
  getActiveKioskDeviceFromCookies,
  isRequestHostAllowedForKiosk,
} from "@/lib/utils/kiosk-device";
import { addCalendarDaysIso, getManilaTodayIso } from "@/lib/utils/scheduling";
import { isStaffOrAdminRole } from "@/lib/utils/roles";

export const dynamic = "force-dynamic";

export default async function WalkInKioskPage(): Promise<React.ReactElement> {
  if (!(await isRequestHostAllowedForKiosk())) {
    notFound();
  }

  const [kioskDevice, user] = await Promise.all([
    getActiveKioskDeviceFromCookies("kiosk"),
    getCurrentHeaderUser(),
  ]);

  const isStaff = isStaffOrAdminRole(user?.role);
  if (!kioskDevice && !isStaff) {
    return (
      <div className="flex min-h-screen flex-col bg-background text-foreground">
        <Suspense
          fallback={<div className="h-16 border-b border-border bg-card/90" />}
        >
          <PublicHeader user={user} />
        </Suspense>

        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto flex w-full max-w-2xl flex-1 items-center px-4 py-12 focus:outline-none sm:px-6"
        >
          <section
            aria-labelledby="kiosk-locked-heading"
            className="w-full space-y-5 rounded-lg border border-border bg-card p-6 text-center sm:p-10"
          >
            <div className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-lg bg-secondary text-primary">
              <LockKeyhole className="h-7 w-7" aria-hidden="true" />
            </div>

            <div className="space-y-2">
              <h1
                id="kiosk-locked-heading"
                className="font-display text-2xl font-bold tracking-tight text-foreground sm:text-3xl"
              >
                Parish Office Kiosk Only
              </h1>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Walk-in queue registration is available exclusively on
                staff-activated parish office tablets inside{" "}
                <strong>{PARISH_INFO.name}</strong>. For online requests from
                home, please sign in or create a parishioner account.
              </p>
            </div>

            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <Link
                href="/?auth=login"
                className="inline-flex min-h-11 items-center justify-center rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-xs hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                Log In / Sign Up for Online Service
              </Link>
              <Link
                href="/?auth=login&next=/staff"
                className="inline-flex min-h-11 items-center justify-center rounded-xl border border-border bg-background px-5 py-2.5 text-sm font-semibold text-foreground hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                Parish Staff Sign In
              </Link>
            </div>

            <div className="pt-2">
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Back to ParoKonek Home</span>
              </Link>
            </div>
          </section>
        </main>

        <SiteFooter />
      </div>
    );
  }

  const [scheduleData, settingsMap] = await Promise.all([
    fetchPublicParishScheduleData(),
    fetchServiceSettingsMap(),
  ]);

  const todayIso = getManilaTodayIso();
  const massSetting = settingsMap.get("mass_intention");
  const massLeadDays = massSetting?.min_lead_days ?? 2;
  const minMassDateIso = addCalendarDaysIso(todayIso, massLeadDays);

  const closedDatesMap: Record<string, string> = {};
  for (const row of scheduleData.upcomingClosedDates) {
    closedDatesMap[row.closed_date] = row.reason;
  }

  const services: KioskServiceOption[] = ALL_PARISH_SERVICES.map((service) => {
    const live = settingsMap.get(service.serviceType);
    return {
      serviceType: service.serviceType,
      title: live?.display_name ?? service.title,
      shortLabel: service.shortLabel,
      category: service.category,
      tier: service.tier,
      summary: service.kioskSummary ?? service.summary,
      isAccepting: live ? live.is_accepting_requests : true,
    };
  });

  const isLockedKiosk = Boolean(kioskDevice);

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      {isLockedKiosk ? (
        <header className="border-b-2 border-gold bg-brand px-4 py-3 text-brand-foreground sm:px-6 print:hidden">
          <div className="mx-auto flex max-w-4xl items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Image
                src="/parokonek-logo.jpg"
                alt="ParoKonek Logo"
                width={38}
                height={38}
                className="h-9 w-9 rounded-md border border-border bg-white object-cover"
              />
              <div>
                <p className="font-display text-base font-bold leading-tight">
                  {PARISH_INFO.systemName} Office Kiosk
                </p>
                <p className="text-xs opacity-90">
                  {PARISH_INFO.name}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <span className="hidden rounded-md bg-background/15 px-3 py-1 text-xs font-semibold sm:inline-flex">
                Active Office Kiosk
              </span>
              <ThemeToggle />
            </div>
          </div>
        </header>
      ) : (
        <div className="print:hidden">
          <Suspense
            fallback={<div className="sticky top-0 z-40 h-16 border-b border-border bg-card print:hidden" />}
          >
            <PublicHeader user={user} />
          </Suspense>
        </div>
      )}

      <main
        id="main-content"
        tabIndex={-1}
        className="pk-page-settle relative z-0 mx-auto w-full max-w-4xl flex-1 space-y-6 px-4 py-6 focus:outline-none sm:px-6 sm:py-8"
      >
        <header className="space-y-1.5 border-b border-border pb-4 print:hidden">
          <h1 className="font-display flex items-center gap-2.5 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            <Accessibility className="h-6 w-6 shrink-0 text-primary" aria-hidden="true" />
            <span>Walk-In Service Request</span>
          </h1>
          <p className="text-sm text-muted-foreground sm:text-base">
            Quick counter queue request for walk-in and elderly visitors. No
            online account or ID upload needed.
          </p>
        </header>

        <WalkInKioskWizard
          services={services}
          schedules={scheduleData.massSchedules}
          todayIso={todayIso}
          minMassDateIso={minMassDateIso}
          massLeadDays={massLeadDays}
          closedDatesMap={closedDatesMap}
          isKioskDeviceMode={isLockedKiosk}
        />
      </main>

      {!isLockedKiosk && (
        <div className="print:hidden">
          <SiteFooter />
        </div>
      )}
    </div>
  );
}
