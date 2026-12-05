"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  FileCheck2,
  Loader2,
  Plus,
  Printer,
  QrCode,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import { DatePickerField } from "@/components/date-picker-field";
import { PhMobileInput } from "@/components/ph-mobile-input";
import { PurposeSelectField } from "@/components/purpose-select-field";
import type { MassScheduleOption } from "@/components/services/mass-intention-form";
import {
  checkInOnlineClaimAction,
  clearKioskGuestSessionAction,
  deactivateKioskDeviceAction,
  submitWalkInCertificateAction,
  submitWalkInMassIntentionAction,
  type WalkInQueueSlip,
} from "@/lib/actions/walk-in";
import { ALL_PARISH_SERVICES, PARISH_INFO } from "@/lib/constants/parish";
import { sanitizeFullNameInput } from "@/lib/utils/name";
import { format24hTimeTo12h } from "@/lib/utils/requests-display";
import {
  addCalendarDaysIso,
  formatReadableDate,
  getIsoDayOfWeek,
} from "@/lib/utils/scheduling";
import {
  INTENTION_TYPES,
  MAX_MASS_INTENTION_ITEMS,
  MAX_MASS_INTENTION_NOTES_CHARS,
  NO_RECORD_SCOPE_OPTIONS,
  PERMISSION_SACRAMENT_OPTIONS,
  type MassIntentionItemInput,
} from "@/lib/validations/requests";
import {
  onlineClaimCheckInSchema,
  walkInGuestInfoSchema,
} from "@/lib/validations/walk-in";
import type { ServiceType } from "@/types/database";

export interface KioskServiceOption {
  serviceType: ServiceType;
  title: string;
  shortLabel: string;
  category: "certificate" | "service";
  tier?: "featured" | "other";
  summary: string;
  isAccepting: boolean;
}

interface WalkInKioskWizardProps {
  services: KioskServiceOption[];
  schedules: MassScheduleOption[];
  todayIso: string;
  minMassDateIso: string;
  massLeadDays: number;
  closedDatesMap: Record<string, string>;
  isKioskDeviceMode?: boolean;
}

interface CertificateDetailsState {
  baptizedFullName: string;
  approximateBaptismDate: string;
  subjectFullName: string;
  sacramentDate: string;
  schoolOrProgram: string;
  sponsorNames: string;
  birthDate: string;
  parishAddress: string;
  yearsInParish: string;
  targetSacrament: string;
  receivingParish: string;
  targetDate: string;
  recordScope: string;
  fatherName: string;
  motherName: string;
  purpose: string;
}

const EMPTY_CERTIFICATE_DETAILS: CertificateDetailsState = {
  baptizedFullName: "",
  approximateBaptismDate: "",
  subjectFullName: "",
  sacramentDate: "",
  schoolOrProgram: "",
  sponsorNames: "",
  birthDate: "",
  parishAddress: "",
  yearsInParish: "",
  targetSacrament: PERMISSION_SACRAMENT_OPTIONS[0],
  receivingParish: "",
  targetDate: "",
  recordScope: NO_RECORD_SCOPE_OPTIONS[0],
  fatherName: "",
  motherName: "",
  purpose: "",
};

function findFirstAvailableMassDate(
  minDateIso: string,
  schedules: MassScheduleOption[],
  closedDatesMap: Record<string, string>
): string {
  const allowedDows = new Set(schedules.map((s) => s.day_of_week));
  if (allowedDows.size === 0) return minDateIso;

  let cursor = minDateIso;
  for (let i = 0; i < 60; i += 1) {
    const dow = getIsoDayOfWeek(cursor);
    if (dow !== null && allowedDows.has(dow) && !(cursor in closedDatesMap)) {
      return cursor;
    }
    cursor = addCalendarDaysIso(cursor, 1);
  }
  return minDateIso;
}

function getDefaultScheduleIdForDate(
  dateIso: string,
  schedules: MassScheduleOption[]
): string {
  const dow = getIsoDayOfWeek(dateIso);
  if (dow === null) return "";
  return schedules.find((s) => s.day_of_week === dow)?.id ?? "";
}

export function WalkInKioskWizard({
  services,
  schedules,
  todayIso,
  minMassDateIso,
  massLeadDays,
  closedDatesMap,
  isKioskDeviceMode = false,
}: WalkInKioskWizardProps): React.ReactElement {
  const router = useRouter();
  const [step, setStep] = React.useState<1 | 2 | 3>(1);
  const [kioskFlow, setKioskFlow] = React.useState<"walk_in" | "online_claim">(
    "walk_in"
  );
  const [claimCode, setClaimCode] = React.useState("");
  const [selectedServiceType, setSelectedServiceType] =
    React.useState<ServiceType | null>(null);
  const [kioskNotice, setKioskNotice] = React.useState<string | null>(null);
  const [confirmExitKiosk, setConfirmExitKiosk] = React.useState(false);
  const [exitingKiosk, setExitingKiosk] = React.useState(false);

  const [fullName, setFullName] = React.useState("");
  const [contactNumber, setContactNumber] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [details, setDetails] = React.useState<CertificateDetailsState>(
    EMPTY_CERTIFICATE_DETAILS
  );

  const allowedMassDows = React.useMemo(
    () => Array.from(new Set(schedules.map((s) => s.day_of_week))),
    [schedules]
  );

  const defaultMassDate = React.useMemo(
    () => findFirstAvailableMassDate(minMassDateIso, schedules, closedDatesMap),
    [closedDatesMap, minMassDateIso, schedules]
  );

  const createEmptyIntention = React.useCallback(
    (): MassIntentionItemInput => ({
      intentionType: "thanksgiving",
      intentionNames: "",
      massDate: defaultMassDate,
      massScheduleId: getDefaultScheduleIdForDate(defaultMassDate, schedules),
      additionalNotes: "",
    }),
    [defaultMassDate, schedules]
  );

  const [intentions, setIntentions] = React.useState<MassIntentionItemInput[]>(
    () => [createEmptyIntention()]
  );

  const [submitting, setSubmitting] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [issuedSlip, setIssuedSlip] = React.useState<WalkInQueueSlip | null>(
    null
  );
  const [secondsRemaining, setSecondsRemaining] = React.useState(60);
  const isResettingRef = React.useRef(false);

  const selectedService = React.useMemo(
    () =>
      services.find((s) => s.serviceType === selectedServiceType) ??
      ALL_PARISH_SERVICES.map((s) => ({
        serviceType: s.serviceType,
        title: s.title,
        shortLabel: s.shortLabel,
        category: s.category,
        summary: s.kioskSummary ?? s.summary,
        isAccepting: true,
      })).find((s) => s.serviceType === selectedServiceType) ??
      null,
    [selectedServiceType, services]
  );

  const finishAndResetKiosk = React.useCallback(async () => {
    if (isResettingRef.current) return;
    isResettingRef.current = true;
    try {
      setFullName("");
      setContactNumber("");
      setEmail("");
      setDetails(EMPTY_CERTIFICATE_DETAILS);
      setIntentions([createEmptyIntention()]);
      setIssuedSlip(null);
      setSelectedServiceType(null);
      setKioskFlow("walk_in");
      setClaimCode("");
      setErrorMessage(null);
      setSecondsRemaining(60);
      setStep(1);
      setKioskNotice("Screen cleared — ready for the next kiosk visitor.");
      await clearKioskGuestSessionAction();
      router.refresh();
    } finally {
      isResettingRef.current = false;
    }
  }, [createEmptyIntention, router]);

  const handleExitKioskMode = async () => {
    setExitingKiosk(true);
    await deactivateKioskDeviceAction();
    window.location.assign("/");
  };

  // Countdown + post-print fast privacy auto-logout on Step 3
  React.useEffect(() => {
    if (step !== 3 || !issuedSlip) return;

    const timer = window.setInterval(() => {
      setSecondsRemaining((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          void finishAndResetKiosk();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    const handleAfterPrint = () => {
      setSecondsRemaining((prev) => Math.min(prev, 5));
    };

    window.addEventListener("afterprint", handleAfterPrint);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("afterprint", handleAfterPrint);
    };
  }, [finishAndResetKiosk, issuedSlip, step]);

  const handleSelectService = (serviceType: ServiceType) => {
    setKioskFlow("walk_in");
    setSelectedServiceType(serviceType);
    setErrorMessage(null);
    setKioskNotice(null);
    setStep(2);
  };

  const handleSelectOnlineClaim = () => {
    setKioskFlow("online_claim");
    setSelectedServiceType(null);
    setClaimCode("");
    setErrorMessage(null);
    setKioskNotice(null);
    setStep(2);
  };

  const handleSubmitOnlineClaim = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();
    setErrorMessage(null);

    const parsed = onlineClaimCheckInSchema.safeParse({ code: claimCode });
    if (!parsed.success) {
      setErrorMessage(
        parsed.error.issues[0]?.message ??
          "Please enter your QR ticket code (PKT-...) or request reference (PK-...)."
      );
      return;
    }

    setSubmitting(true);
    const res = await checkInOnlineClaimAction({ code: parsed.data.code });
    setSubmitting(false);

    if (!res.success || !res.slip) {
      setErrorMessage(res.message);
      return;
    }

    isResettingRef.current = false;
    setSecondsRemaining(60);
    setIssuedSlip(res.slip);
    setStep(3);
  };

  const updateDetailField = <K extends keyof CertificateDetailsState>(
    key: K,
    value: CertificateDetailsState[K]
  ) => {
    setDetails((prev) => ({ ...prev, [key]: value }));
  };

  const updateIntentionField = <K extends keyof MassIntentionItemInput>(
    index: number,
    key: K,
    value: MassIntentionItemInput[K]
  ) => {
    setIntentions((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, [key]: value } : item))
    );
  };

  const handleIntentionDateChange = (index: number, nextDate: string) => {
    const nextDefaultSlot = getDefaultScheduleIdForDate(nextDate, schedules);
    setIntentions((prev) =>
      prev.map((item, idx) => {
        if (idx !== index) return item;
        const dow = getIsoDayOfWeek(nextDate);
        const currentStillValid =
          dow !== null &&
          schedules.some(
            (s) => s.id === item.massScheduleId && s.day_of_week === dow
          );
        return {
          ...item,
          massDate: nextDate,
          massScheduleId: currentStillValid
            ? item.massScheduleId
            : nextDefaultSlot,
        };
      })
    );
  };

  const handleSubmitWalkIn = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedServiceType) return;

    setErrorMessage(null);

    const guestCheck = walkInGuestInfoSchema.safeParse({
      fullName,
      contactNumber,
      email,
    });
    if (!guestCheck.success) {
      setErrorMessage(
        guestCheck.error.issues[0]?.message ??
          "Please check your name and +63 mobile number."
      );
      return;
    }

    setSubmitting(true);

    if (selectedServiceType === "mass_intention") {
      const res = await submitWalkInMassIntentionAction({
        guest: guestCheck.data,
        items: intentions,
      });
      setSubmitting(false);

      if (!res.success || !res.slip) {
        setErrorMessage(res.message);
        return;
      }

      isResettingRef.current = false;
      setSecondsRemaining(60);
      setIssuedSlip(res.slip);
      setStep(3);
      return;
    }

    const res = await submitWalkInCertificateAction({
      serviceType: selectedServiceType,
      guest: guestCheck.data,
      details: {
        baptizedFullName: details.baptizedFullName,
        approximateBaptismDate: details.approximateBaptismDate,
        subjectFullName: details.subjectFullName,
        sacramentDate: details.sacramentDate,
        schoolOrProgram: details.schoolOrProgram || undefined,
        sponsorNames: details.sponsorNames || undefined,
        birthDate: details.birthDate,
        parishAddress: details.parishAddress,
        yearsInParish: details.yearsInParish || undefined,
        targetSacrament: details.targetSacrament,
        receivingParish: details.receivingParish,
        targetDate: details.targetDate,
        recordScope: details.recordScope,
        fatherName: details.fatherName,
        motherName: details.motherName,
        purpose: details.purpose,
      },
    });
    setSubmitting(false);

    if (!res.success || !res.slip) {
      setErrorMessage(res.message);
      return;
    }

    isResettingRef.current = false;
    setSecondsRemaining(60);
    setIssuedSlip(res.slip);
    setStep(3);
  };

  const inputClass =
    "min-h-12 w-full rounded-xl border border-input bg-background px-4 py-2.5 text-base text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

  return (
    <div className="space-y-6">
      {/* Kiosk Progress Stepper */}
      <nav
        aria-label="Walk-in kiosk steps"
        className="grid grid-cols-3 gap-2 rounded-lg border border-border bg-card p-2 print:hidden"
      >
        {[
          { num: 1 as const, label: "1. Choose Option" },
          {
            num: 2 as const,
            label:
              kioskFlow === "online_claim"
                ? "2. Enter Ticket / Ref"
                : "2. Request Details",
          },
          { num: 3 as const, label: "3. Queue Number Slip" },
        ].map((item) => {
          const isCurrent = step === item.num;
          const isCompleted = step > item.num;
          return (
            <div
              key={item.num}
              aria-current={isCurrent ? "step" : undefined}
              className={`flex min-h-11 items-center justify-center rounded-md px-3 py-2 text-center text-xs font-bold sm:text-sm ${
                isCurrent
                  ? "bg-primary text-primary-foreground"
                  : isCompleted
                  ? "bg-success/15 text-success"
                  : "text-muted-foreground"
              }`}
            >
              <span>{item.label}</span>
            </div>
          );
        })}
      </nav>

      {/* STEP 1: SELECT SERVICE */}
      {step === 1 && (
        <section
          aria-labelledby="kiosk-step-1-heading"
          className="pk-step-in space-y-6 rounded-lg border border-border bg-card p-6 sm:p-8"
        >
          {kioskNotice && (
            <div
              role="status"
              className="flex items-center gap-2 rounded-lg border border-success/40 bg-success/10 p-3.5 text-sm font-medium text-success"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{kioskNotice}</span>
            </div>
          )}

          <div className="space-y-1.5">
            <h2
              id="kiosk-step-1-heading"
              className="font-display text-xl font-bold tracking-tight text-foreground sm:text-2xl"
            >
              How can we assist you at the counter today?
            </h2>
            <p className="text-sm text-muted-foreground sm:text-base">
              Claim an approved online request in the shared queue, or submit a
              new walk-in request below without signing in or uploading files.
            </p>
          </div>

          {/* 1. Approved Online Claim Check-In Option */}
          <button
            type="button"
            onClick={handleSelectOnlineClaim}
            data-testid="kiosk-online-claim-button"
            className="group pk-press flex w-full flex-col justify-between gap-3 rounded-lg border-2 border-primary/50 bg-secondary/45 p-5 text-left hover:border-primary hover:bg-secondary/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:flex-row sm:items-center"
          >
            <div className="flex items-start gap-3.5">
              <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-brand text-brand-foreground">
                <QrCode className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="space-y-1">
                <p className="font-display text-lg font-bold text-foreground sm:text-xl">
                  Claim Approved Online Request (Get Queue Number)
                </p>
                <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
                  Already requested online? Enter your{" "}
                  <span className="font-mono font-semibold text-foreground">
                    PKT-...
                  </span>{" "}
                  QR code or{" "}
                  <span className="font-mono font-semibold text-foreground">
                    PK-...
                  </span>{" "}
                  reference number to receive a fair first-come, first-served
                  claiming number.
                </p>
              </div>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1.5 text-sm font-bold text-primary">
              <span>Check In</span>
              <ArrowRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true" />
            </span>
          </button>

          {/* 2. Most Requested Walk-In Services (3-col) & Other Certificates (2x2) */}
          {(() => {
            const FEATURED_SET = new Set<ServiceType>([
              "baptismal_cert",
              "mass_intention",
              "first_communion_cert",
            ]);
            const featuredList = services.filter((s) =>
              s.tier ? s.tier === "featured" : FEATURED_SET.has(s.serviceType)
            );
            const otherList = services.filter((s) =>
              s.tier ? s.tier === "other" : !FEATURED_SET.has(s.serviceType)
            );
            return (
              <div className="space-y-6">
                {featuredList.length > 0 && (
                  <div className="space-y-3">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      Most Requested at the Counter
                    </h3>
                    <div className="grid gap-3.5 md:grid-cols-3">
                      {featuredList.map((service) => (
                        <button
                          key={service.serviceType}
                          type="button"
                          disabled={!service.isAccepting}
                          onClick={() => handleSelectService(service.serviceType)}
                          className="group pk-press flex min-h-28 flex-col justify-between gap-2 rounded-lg border-2 border-border bg-background p-5 text-left hover:border-primary hover:bg-accent/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <div className="flex w-full items-start justify-between gap-2">
                            <span className="font-display text-lg font-bold text-foreground">
                              {service.title}
                            </span>
                            <ArrowRight
                              className="mt-1 h-5 w-5 shrink-0 text-primary transition-transform duration-150 group-hover:translate-x-0.5"
                              aria-hidden="true"
                            />
                          </div>
                          <p className="text-sm leading-relaxed text-muted-foreground">
                            {service.isAccepting
                              ? service.summary
                              : "Currently paused by the parish office."}
                          </p>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {otherList.length > 0 && (
                  <div className="space-y-3 border-t border-border pt-5">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                      Other Parish Certificates
                    </h3>
                    <div className="grid gap-3.5 sm:grid-cols-2">
                      {otherList.map((service) => (
                        <button
                          key={service.serviceType}
                          type="button"
                          disabled={!service.isAccepting}
                          onClick={() => handleSelectService(service.serviceType)}
                          className="group pk-press flex min-h-24 flex-col justify-between gap-2 rounded-lg border border-border bg-background p-4 text-left hover:border-primary hover:bg-accent/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <div className="flex w-full items-start justify-between gap-2">
                            <span className="font-display text-base font-bold text-foreground sm:text-lg">
                              {service.title}
                            </span>
                            <ArrowRight
                              className="mt-0.5 h-5 w-5 shrink-0 text-primary transition-transform duration-150 group-hover:translate-x-0.5"
                              aria-hidden="true"
                            />
                          </div>
                          <p className="text-sm leading-relaxed text-muted-foreground">
                            {service.isAccepting
                              ? service.summary
                              : "Currently paused by the parish office."}
                          </p>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
            {isKioskDeviceMode ? (
              <div className="flex flex-wrap items-center gap-2">
                {confirmExitKiosk ? (
                  <>
                    <span className="text-xs font-semibold text-foreground">
                      Lock out kiosk mode on this device?
                    </span>
                    <button
                      type="button"
                      disabled={exitingKiosk}
                      onClick={() => void handleExitKioskMode()}
                      className="inline-flex min-h-9 items-center rounded-lg bg-destructive px-3 py-1.5 text-xs font-semibold text-destructive-foreground hover:opacity-90 disabled:opacity-60"
                    >
                      {exitingKiosk ? "Locking..." : "Confirm Exit Kiosk"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmExitKiosk(false)}
                      className="inline-flex min-h-9 items-center rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground hover:bg-accent"
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmExitKiosk(true)}
                    className="inline-flex min-h-9 items-center rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-semibold text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    Exit Kiosk Mode (Staff Only)
                  </button>
                )}
              </div>
            ) : (
              <Link
                href="/staff"
                className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-background px-4 py-2 text-sm font-semibold text-foreground hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>Return to Staff Dashboard</span>
              </Link>
            )}

            <Link
              href="/queue-display"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <span>View Live Queue Screen</span>
            </Link>
          </div>
        </section>
      )}

      {/* STEP 2A: ONLINE CLAIM CHECK-IN */}
      {step === 2 && kioskFlow === "online_claim" && (
        <form
          onSubmit={handleSubmitOnlineClaim}
          noValidate
          className="pk-step-in space-y-6 rounded-lg border border-border bg-card p-6 sm:p-8"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
            <div className="space-y-1">
              <p className="text-xs font-bold uppercase tracking-wider text-primary">
                Online Request Claim Check-In
              </p>
              <h2 className="text-xl font-bold text-foreground sm:text-2xl">
                Get Your Counter Claim Number
              </h2>
            </div>

            <button
              type="button"
              onClick={() => {
                setStep(1);
                setKioskFlow("walk_in");
                setErrorMessage(null);
              }}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-border bg-background px-4 py-2 text-sm font-semibold text-foreground hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Back to Options</span>
            </button>
          </div>

          <div className="flex items-start gap-3 rounded-xl border border-info/30 bg-info/10 p-4 text-sm text-foreground">
            <QrCode
              className="mt-0.5 h-5 w-5 shrink-0 text-info"
              aria-hidden="true"
            />
            <p>
              Fair first-come, first-served queue: enter the{" "}
              <strong className="font-mono">PKT-XXXX-XXXX-XXXX</strong> code
              from your QR pass or your{" "}
              <strong className="font-mono">PK-YYYY-XXXXX</strong> reference
              number to join today&apos;s counter line.
            </p>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm font-medium text-destructive"
            >
              <AlertCircle
                className="mt-0.5 h-5 w-5 shrink-0"
                aria-hidden="true"
              />
              <span>{errorMessage}</span>
            </div>
          )}

          <div className="space-y-2">
            <label
              htmlFor="kiosk-claim-code"
              className="block text-sm font-semibold text-foreground"
            >
              QR Ticket Code or Request Reference{" "}
              <span className="text-destructive">*</span>
            </label>
            <input
              id="kiosk-claim-code"
              type="text"
              autoFocus
              required
              autoCapitalize="characters"
              placeholder="e.g., PKT-8492-K7MN-3PQR or PK-2026-00425"
              value={claimCode}
              onChange={(e) => setClaimCode(e.target.value.toUpperCase())}
              className={`${inputClass} font-mono uppercase`}
            />
            <p className="text-xs text-muted-foreground">
              Available only for Approved requests with an active QR ticket pass.
            </p>
          </div>

          <button
            type="submit"
            disabled={submitting}
            data-testid="kiosk-claim-submit-button"
            className="inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-xl bg-primary px-6 py-3 text-base font-bold text-primary-foreground shadow-xs transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60"
          >
            {submitting && (
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
            )}
            <span>
              {submitting ? "Checking In & Issuing Number..." : "Get Queue Number"}
            </span>
          </button>
        </form>
      )}

      {/* STEP 2B: ENTER GUEST + SERVICE DETAILS (ZERO FILE UPLOADS) */}
      {step === 2 && kioskFlow === "walk_in" && selectedService && (
        <form
          onSubmit={handleSubmitWalkIn}
          noValidate
          className="pk-step-in space-y-6 rounded-lg border border-border bg-card p-6 sm:p-8"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
            <div className="space-y-1">
              <p className="text-xs font-bold uppercase tracking-wider text-primary">
                Walk-In Kiosk Form
              </p>
              <h2 className="text-xl font-bold text-foreground sm:text-2xl">
                {selectedService.title}
              </h2>
            </div>

            <button
              type="button"
              onClick={() => {
                setStep(1);
                setErrorMessage(null);
              }}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-border bg-background px-4 py-2 text-sm font-semibold text-foreground hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Change Service</span>
            </button>
          </div>

          {/* Explicit No-ID-Upload Notice */}
          <div className="flex items-start gap-3 rounded-xl border border-info/30 bg-info/10 p-4 text-sm text-foreground">
            <ShieldCheck
              className="mt-0.5 h-5 w-5 shrink-0 text-info"
              aria-hidden="true"
            />
            <p>
              <strong>No upload needed.</strong> Present any valid physical ID at
              the parish counter when your queue number is called.
            </p>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm font-medium text-destructive"
            >
              <AlertCircle
                className="mt-0.5 h-5 w-5 shrink-0"
                aria-hidden="true"
              />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Guest Contact Details */}
          <fieldset className="space-y-4 rounded-xl border border-border bg-muted/20 p-5">
            <legend className="px-1 text-base font-bold text-foreground">
              Your Name &amp; Contact Information
            </legend>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <label
                  htmlFor="walkin-full-name"
                  className="block text-sm font-semibold text-foreground"
                >
                  Full Name of Visitor / Requester{" "}
                  <span className="text-destructive">*</span>
                </label>
                <input
                  id="walkin-full-name"
                  type="text"
                  autoComplete="name"
                  required
                  maxLength={120}
                  placeholder="e.g., Rosario Dela Cruz"
                  value={fullName}
                  onChange={(e) => setFullName(sanitizeFullNameInput(e.target.value))}
                  className={inputClass}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="walkin-contact"
                  className="block text-sm font-semibold text-foreground"
                >
                  Mobile Number (PH +63){" "}
                  <span className="text-destructive">*</span>
                </label>
                <PhMobileInput
                  id="walkin-contact"
                  name="walkInContactNumber"
                  value={contactNumber}
                  onChange={setContactNumber}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="walkin-email"
                  className="block text-sm font-semibold text-foreground"
                >
                  Email Address{" "}
                  <span className="font-normal text-muted-foreground">
                    (Optional — for status updates)
                  </span>
                </label>
                <input
                  id="walkin-email"
                  type="email"
                  autoComplete="email"
                  placeholder="name@example.com (optional)"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={inputClass}
                />
              </div>
            </div>
          </fieldset>

          {/* Service Specific Fields */}
          {selectedService.serviceType === "mass_intention" ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-bold text-foreground">
                  Mass Intention Details ({intentions.length}/
                  {MAX_MASS_INTENTION_ITEMS})
                </h3>
                {intentions.length < MAX_MASS_INTENTION_ITEMS && (
                  <button
                    type="button"
                    onClick={() =>
                      setIntentions((prev) => [...prev, createEmptyIntention()])
                    }
                    className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-primary/40 bg-secondary/40 px-4 py-2 text-sm font-semibold text-foreground hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    <Plus className="h-4 w-4 text-primary" aria-hidden="true" />
                    <span>Add Another Intention</span>
                  </button>
                )}
              </div>

              {intentions.map((item, idx) => {
                const selectedDow = getIsoDayOfWeek(item.massDate);
                const daySlots = schedules.filter(
                  (s) => s.day_of_week === selectedDow
                );
                const notesLen = (item.additionalNotes ?? "").length;

                return (
                  <div
                    key={idx}
                    className="space-y-4 rounded-xl border border-border bg-background p-5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-primary">
                        Mass Intention #{idx + 1}
                      </span>
                      {intentions.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setIntentions((prev) =>
                              prev.filter((_, i) => i !== idx)
                            )
                          }
                          className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-destructive/30 px-2.5 py-1 text-xs font-semibold text-destructive hover:bg-destructive/10"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Remove</span>
                        </button>
                      )}
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5 sm:col-span-2">
                        <label
                          htmlFor={`walkin-intention-type-${idx}`}
                          className="block text-sm font-semibold text-foreground"
                        >
                          Intention Type
                        </label>
                        <select
                          id={`walkin-intention-type-${idx}`}
                          value={item.intentionType}
                          onChange={(e) =>
                            updateIntentionField(
                              idx,
                              "intentionType",
                              e.target.value as MassIntentionItemInput["intentionType"]
                            )
                          }
                          className={inputClass}
                        >
                          {INTENTION_TYPES.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-1.5 sm:col-span-2">
                        <label
                          htmlFor={`walkin-intention-names-${idx}`}
                          className="block text-sm font-semibold text-foreground"
                        >
                          Name(s) to Include in Mass{" "}
                          <span className="text-destructive">*</span>
                        </label>
                        <textarea
                          id={`walkin-intention-names-${idx}`}
                          rows={2}
                          required
                          placeholder="e.g., + Juan Dela Cruz, Santos Family Thanksgiving"
                          value={item.intentionNames}
                          onChange={(e) =>
                            updateIntentionField(
                              idx,
                              "intentionNames",
                              e.target.value
                            )
                          }
                          className="w-full rounded-xl border border-input bg-background px-4 py-2.5 text-base text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor={`walkin-mass-date-${idx}`}
                          className="block text-sm font-semibold text-foreground"
                        >
                          Preferred Mass Date (At least {massLeadDays} days ahead)
                        </label>
                        <DatePickerField
                          id={`walkin-mass-date-${idx}`}
                          name={`walkinMassDate_${idx}`}
                          value={item.massDate}
                          onChange={(val) => handleIntentionDateChange(idx, val)}
                          minDateIso={minMassDateIso}
                          allowedDaysOfWeek={
                            allowedMassDows.length > 0 ? allowedMassDows : undefined
                          }
                          disabledDates={closedDatesMap}
                          placeholder="Select Mass date"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor={`walkin-mass-schedule-${idx}`}
                          className="block text-sm font-semibold text-foreground"
                        >
                          Mass Schedule
                        </label>
                        <select
                          id={`walkin-mass-schedule-${idx}`}
                          value={item.massScheduleId}
                          onChange={(e) =>
                            updateIntentionField(
                              idx,
                              "massScheduleId",
                              e.target.value
                            )
                          }
                          className={inputClass}
                        >
                          {daySlots.length === 0 ? (
                            <option value="">No active Mass slot on this date</option>
                          ) : (
                            daySlots.map((slot) => (
                              <option key={slot.id} value={slot.id}>
                                {format24hTimeTo12h(slot.mass_time)} — {slot.label}
                              </option>
                            ))
                          )}
                        </select>
                      </div>

                      <div className="space-y-1.5 sm:col-span-2">
                        <div className="flex items-center justify-between gap-2">
                          <label
                            htmlFor={`walkin-intention-notes-${idx}`}
                            className="block text-sm font-semibold text-foreground"
                          >
                            Additional Notes (Optional)
                          </label>
                          <span className="text-xs font-medium text-muted-foreground tabular-nums">
                            {notesLen}/{MAX_MASS_INTENTION_NOTES_CHARS}
                          </span>
                        </div>
                        <textarea
                          id={`walkin-intention-notes-${idx}`}
                          rows={2}
                          maxLength={MAX_MASS_INTENTION_NOTES_CHARS}
                          placeholder="Short note for parish staff (max 150 characters)"
                          value={item.additionalNotes ?? ""}
                          onChange={(e) =>
                            updateIntentionField(
                              idx,
                              "additionalNotes",
                              e.target.value
                            )
                          }
                          className="w-full rounded-xl border border-input bg-background px-4 py-2.5 text-base text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <fieldset className="space-y-4 rounded-xl border border-border bg-muted/20 p-5">
              <legend className="px-1 text-base font-bold text-foreground">
                Certificate Record Information
              </legend>

              <div className="grid gap-4 sm:grid-cols-2">
                {selectedService.serviceType === "baptismal_cert" && (
                  <>
                    <div className="space-y-1.5 sm:col-span-2">
                      <label
                        htmlFor="walkin-baptizedFullName"
                        className="block text-sm font-semibold text-foreground"
                      >
                        Full Name of Baptized Person{" "}
                        <span className="text-destructive">*</span>
                      </label>
                      <input
                        id="walkin-baptizedFullName"
                        type="text"
                        required
                        placeholder="e.g., Maria Clara Santos"
                        value={details.baptizedFullName}
                        onChange={(e) =>
                          updateDetailField("baptizedFullName", e.target.value)
                        }
                        className={inputClass}
                      />
                    </div>
                    <div className="space-y-1.5 sm:col-span-2">
                      <label
                        htmlFor="walkin-approximateBaptismDate"
                        className="block text-sm font-semibold text-foreground"
                      >
                        Date or Approximate Month / Year of Baptism{" "}
                        <span className="text-destructive">*</span>
                      </label>
                      <DatePickerField
                        id="walkin-approximateBaptismDate"
                        name="approximateBaptismDate"
                        value={details.approximateBaptismDate}
                        onChange={(val) =>
                          updateDetailField("approximateBaptismDate", val)
                        }
                        maxDateIso={todayIso}
                        allowApproximateMonthYear
                        placeholder="Select exact date or month / year"
                      />
                    </div>
                  </>
                )}

                {(selectedService.serviceType === "first_communion_cert" ||
                  selectedService.serviceType === "confirmation_cert") && (
                  <>
                    <div className="space-y-1.5 sm:col-span-2">
                      <label
                        htmlFor="walkin-subjectFullName"
                        className="block text-sm font-semibold text-foreground"
                      >
                        {selectedService.serviceType === "first_communion_cert"
                          ? "Full Name of Communicant"
                          : "Full Name of Confirmed Person"}{" "}
                        <span className="text-destructive">*</span>
                      </label>
                      <input
                        id="walkin-subjectFullName"
                        type="text"
                        required
                        value={details.subjectFullName}
                        onChange={(e) =>
                          updateDetailField("subjectFullName", e.target.value)
                        }
                        className={inputClass}
                      />
                    </div>
                    <div className="space-y-1.5 sm:col-span-2">
                      <label
                        htmlFor="walkin-sacramentDate"
                        className="block text-sm font-semibold text-foreground"
                      >
                        {selectedService.serviceType === "first_communion_cert"
                          ? "Date or Approximate Month / Year of 1st Communion"
                          : "Date or Approximate Month / Year of Confirmation"}{" "}
                        <span className="text-destructive">*</span>
                      </label>
                      <DatePickerField
                        id="walkin-sacramentDate"
                        name="sacramentDate"
                        value={details.sacramentDate}
                        onChange={(val) =>
                          updateDetailField("sacramentDate", val)
                        }
                        maxDateIso={todayIso}
                        allowApproximateMonthYear
                        placeholder="Select exact date or month / year"
                      />
                    </div>
                  </>
                )}

                {selectedService.serviceType === "good_moral_cert" && (
                  <>
                    <div className="space-y-1.5 sm:col-span-2">
                      <label
                        htmlFor="walkin-subjectFullName"
                        className="block text-sm font-semibold text-foreground"
                      >
                        Full Name of Parishioner{" "}
                        <span className="text-destructive">*</span>
                      </label>
                      <input
                        id="walkin-subjectFullName"
                        type="text"
                        required
                        value={details.subjectFullName}
                        onChange={(e) =>
                          updateDetailField("subjectFullName", e.target.value)
                        }
                        className={inputClass}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label
                        htmlFor="walkin-birthDate"
                        className="block text-sm font-semibold text-foreground"
                      >
                        Date of Birth{" "}
                        <span className="text-destructive">*</span>
                      </label>
                      <DatePickerField
                        id="walkin-birthDate"
                        name="birthDate"
                        value={details.birthDate}
                        onChange={(val) => updateDetailField("birthDate", val)}
                        maxDateIso={todayIso}
                        placeholder="Select date of birth"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label
                        htmlFor="walkin-yearsInParish"
                        className="block text-sm font-semibold text-foreground"
                      >
                        Years in Parish (Optional)
                      </label>
                      <input
                        id="walkin-yearsInParish"
                        type="text"
                        placeholder="e.g., 10 years"
                        value={details.yearsInParish}
                        onChange={(e) =>
                          updateDetailField("yearsInParish", e.target.value)
                        }
                        className={inputClass}
                      />
                    </div>
                    <div className="space-y-1.5 sm:col-span-2">
                      <label
                        htmlFor="walkin-parishAddress"
                        className="block text-sm font-semibold text-foreground"
                      >
                        Current Parish / Barangay Address{" "}
                        <span className="text-destructive">*</span>
                      </label>
                      <input
                        id="walkin-parishAddress"
                        type="text"
                        required
                        placeholder="e.g., Brgy. 628, Sta. Mesa, Manila"
                        value={details.parishAddress}
                        onChange={(e) =>
                          updateDetailField("parishAddress", e.target.value)
                        }
                        className={inputClass}
                      />
                    </div>
                  </>
                )}

                {selectedService.serviceType === "permission_cert" && (
                  <>
                    <div className="space-y-1.5 sm:col-span-2">
                      <label
                        htmlFor="walkin-subjectFullName"
                        className="block text-sm font-semibold text-foreground"
                      >
                        Recipient&apos;s Full Name{" "}
                        <span className="text-destructive">*</span>
                      </label>
                      <input
                        id="walkin-subjectFullName"
                        type="text"
                        required
                        value={details.subjectFullName}
                        onChange={(e) =>
                          updateDetailField("subjectFullName", e.target.value)
                        }
                        className={inputClass}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label
                        htmlFor="walkin-targetSacrament"
                        className="block text-sm font-semibold text-foreground"
                      >
                        Sacrament Being Permitted
                      </label>
                      <select
                        id="walkin-targetSacrament"
                        value={details.targetSacrament}
                        onChange={(e) =>
                          updateDetailField("targetSacrament", e.target.value)
                        }
                        className={inputClass}
                      >
                        {PERMISSION_SACRAMENT_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <label
                        htmlFor="walkin-targetDate"
                        className="block text-sm font-semibold text-foreground"
                      >
                        Target Sacrament Date{" "}
                        <span className="text-destructive">*</span>
                      </label>
                      <DatePickerField
                        id="walkin-targetDate"
                        name="targetDate"
                        value={details.targetDate}
                        onChange={(val) => updateDetailField("targetDate", val)}
                        minDateIso={todayIso}
                        placeholder="Select target date"
                      />
                    </div>
                    <div className="space-y-1.5 sm:col-span-2">
                      <label
                        htmlFor="walkin-receivingParish"
                        className="block text-sm font-semibold text-foreground"
                      >
                        Receiving / Host Parish Name{" "}
                        <span className="text-destructive">*</span>
                      </label>
                      <input
                        id="walkin-receivingParish"
                        type="text"
                        required
                        value={details.receivingParish}
                        onChange={(e) =>
                          updateDetailField("receivingParish", e.target.value)
                        }
                        className={inputClass}
                      />
                    </div>
                  </>
                )}

                {selectedService.serviceType === "no_record_cert" && (
                  <>
                    <div className="space-y-1.5 sm:col-span-2">
                      <label
                        htmlFor="walkin-subjectFullName"
                        className="block text-sm font-semibold text-foreground"
                      >
                        Full Name to Certify{" "}
                        <span className="text-destructive">*</span>
                      </label>
                      <input
                        id="walkin-subjectFullName"
                        type="text"
                        required
                        value={details.subjectFullName}
                        onChange={(e) =>
                          updateDetailField("subjectFullName", e.target.value)
                        }
                        className={inputClass}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label
                        htmlFor="walkin-recordScope"
                        className="block text-sm font-semibold text-foreground"
                      >
                        Record Certification Scope
                      </label>
                      <select
                        id="walkin-recordScope"
                        value={details.recordScope}
                        onChange={(e) =>
                          updateDetailField("recordScope", e.target.value)
                        }
                        className={inputClass}
                      >
                        {NO_RECORD_SCOPE_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <label
                        htmlFor="walkin-birthDate"
                        className="block text-sm font-semibold text-foreground"
                      >
                        Date of Birth{" "}
                        <span className="text-destructive">*</span>
                      </label>
                      <DatePickerField
                        id="walkin-birthDate"
                        name="birthDate"
                        value={details.birthDate}
                        onChange={(val) => updateDetailField("birthDate", val)}
                        maxDateIso={todayIso}
                        placeholder="Select date of birth"
                      />
                    </div>
                  </>
                )}

                {(selectedService.serviceType === "baptismal_cert" ||
                  selectedService.serviceType === "first_communion_cert" ||
                  selectedService.serviceType === "confirmation_cert" ||
                  selectedService.serviceType === "no_record_cert") && (
                  <>
                    <div className="space-y-1.5">
                      <label
                        htmlFor="walkin-fatherName"
                        className="block text-sm font-semibold text-foreground"
                      >
                        Father&apos;s Full Name{" "}
                        <span className="text-destructive">*</span>
                      </label>
                      <input
                        id="walkin-fatherName"
                        type="text"
                        required
                        value={details.fatherName}
                        onChange={(e) =>
                          updateDetailField("fatherName", e.target.value)
                        }
                        className={inputClass}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label
                        htmlFor="walkin-motherName"
                        className="block text-sm font-semibold text-foreground"
                      >
                        Mother&apos;s Full Name (Maiden){" "}
                        <span className="text-destructive">*</span>
                      </label>
                      <input
                        id="walkin-motherName"
                        type="text"
                        required
                        value={details.motherName}
                        onChange={(e) =>
                          updateDetailField("motherName", e.target.value)
                        }
                        className={inputClass}
                      />
                    </div>
                  </>
                )}

                {selectedService.serviceType === "first_communion_cert" && (
                  <div className="space-y-1.5 sm:col-span-2">
                    <label
                      htmlFor="walkin-schoolOrProgram"
                      className="block text-sm font-semibold text-foreground"
                    >
                      School or Catechism Program (Optional)
                    </label>
                    <input
                      id="walkin-schoolOrProgram"
                      type="text"
                      value={details.schoolOrProgram}
                      onChange={(e) =>
                        updateDetailField("schoolOrProgram", e.target.value)
                      }
                      className={inputClass}
                    />
                  </div>
                )}

                {selectedService.serviceType === "confirmation_cert" && (
                  <div className="space-y-1.5 sm:col-span-2">
                    <label
                      htmlFor="walkin-sponsorNames"
                      className="block text-sm font-semibold text-foreground"
                    >
                      Sponsor(s) / Ninong &amp; Ninang (Optional)
                    </label>
                    <input
                      id="walkin-sponsorNames"
                      type="text"
                      value={details.sponsorNames}
                      onChange={(e) =>
                        updateDetailField("sponsorNames", e.target.value)
                      }
                      className={inputClass}
                    />
                  </div>
                )}

                <div className="space-y-1.5 sm:col-span-2">
                  <label
                    htmlFor="walkin-purpose"
                    className="block text-sm font-semibold text-foreground"
                  >
                    Purpose of Request{" "}
                    <span className="text-destructive">*</span>
                  </label>
                  <PurposeSelectField
                    id="walkin-purpose"
                    value={details.purpose}
                    onChange={(val) => updateDetailField("purpose", val)}
                  />
                </div>
              </div>
            </fieldset>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-xl bg-primary px-6 py-3 text-base font-bold text-primary-foreground shadow-sm transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60"
          >
            {submitting ? (
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles className="h-5 w-5" aria-hidden="true" />
            )}
            <span>
              {submitting
                ? "Getting Your Queue Number..."
                : "Submit & Get Walk-In Queue Number"}
            </span>
          </button>
        </form>
      )}

      {/* STEP 3: PRINTABLE QUEUE SLIP + AUTO PRIVACY RESET */}
      {step === 3 && issuedSlip && (
        <section
          aria-live="polite"
          aria-labelledby="walkin-slip-heading"
          className="pk-step-in space-y-6 rounded-lg border border-border bg-card p-6 sm:p-8"
        >
          <div className="flex items-center gap-3 text-success print:hidden">
            <CheckCircle2 className="h-7 w-7 shrink-0" aria-hidden="true" />
            <div>
              <h2 id="walkin-slip-heading" className="font-display text-xl font-bold sm:text-2xl">
                {issuedSlip.submissionChannel === "online"
                  ? "Claim Queue Number Ready"
                  : "Walk-In Queue Number Ready"}
              </h2>
              <p className="text-sm text-muted-foreground">
                {issuedSlip.alreadyQueued
                  ? "You are already checked into today's counter line. Please keep your existing queue number, then clear this kiosk screen."
                  : "Please print or take note of your queue number, then clear this kiosk screen for the next visitor."}
              </p>
            </div>
          </div>

          {issuedSlip.isBeforeClaimDate && issuedSlip.claimDate && (
            <div
              role="status"
              className="rounded-lg border border-warning/40 bg-warning/10 p-3.5 text-sm text-foreground print:hidden"
            >
              <strong>Heads up:</strong> Your scheduled claim date is{" "}
              <strong>{formatReadableDate(issuedSlip.claimDate)}</strong>. Staff
              will check counter readiness when your number is called.
            </div>
          )}

          {/* Printable Thermal Slip Card */}
          <div
            id="walk-in-queue-slip"
            className="mx-auto max-w-md overflow-hidden rounded-lg border-2 border-brand bg-card text-center"
          >
            <div className="border-b-2 border-gold bg-brand px-5 py-3 text-brand-foreground">
              <p className="text-xs font-bold uppercase tracking-wider">
                {PARISH_INFO.systemName} ·{" "}
                {issuedSlip.submissionChannel === "online"
                  ? "Online Claim Queue Slip"
                  : "Walk-In Queue Slip"}
              </p>
              <p className="text-sm font-semibold opacity-95">
                {PARISH_INFO.name}
              </p>
            </div>

            <div className="space-y-4 p-6">
              <div className="space-y-1 py-1">
                <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                  Your Queue Number
                </p>
                <p className="font-mono text-6xl font-black tracking-tight tabular-nums text-primary">
                  {issuedSlip.queueNumber}
                </p>
                <p className="font-mono text-sm font-semibold text-foreground">
                  Ref: {issuedSlip.referenceNo}
                </p>
              </div>

              <dl className="grid grid-cols-2 gap-3 border-t border-dashed border-border pt-4 text-left text-xs">
                <div>
                  <dt className="font-medium text-muted-foreground">Service</dt>
                  <dd className="font-bold text-foreground">
                    {issuedSlip.serviceLabel}
                    {issuedSlip.intentionCount && issuedSlip.intentionCount > 1
                      ? ` (${issuedSlip.intentionCount})`
                      : ""}
                  </dd>
                </div>
                <div>
                  <dt className="font-medium text-muted-foreground">
                    {issuedSlip.submissionChannel === "online"
                      ? "Claimant"
                      : "Guest Name"}
                  </dt>
                  <dd className="font-bold text-foreground">
                    {issuedSlip.requesterName}
                  </dd>
                </div>
                <div className="col-span-2">
                  <dt className="font-medium text-muted-foreground">
                    {issuedSlip.submissionChannel === "online"
                      ? "Checked In"
                      : "Submitted"}
                  </dt>
                  <dd className="font-medium text-foreground">
                    {issuedSlip.submittedAtManila}
                  </dd>
                </div>
              </dl>

              <div className="rounded-md bg-muted/50 p-3 text-xs font-medium text-foreground">
                <FileCheck2
                  className="mx-auto mb-1 h-4 w-4 text-primary"
                  aria-hidden="true"
                />
                {issuedSlip.submissionChannel === "online"
                  ? "Please watch the parish office TV monitor and present your QR pass and valid physical ID when your number is called."
                  : "Please watch the parish office TV monitor and bring any valid physical ID when your number is called."}
              </div>
            </div>
          </div>

          {/* Kiosk Print & Auto-Reset Controls */}
          <div className="space-y-3 print:hidden">
            <div className="flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-primary px-6 py-2.5 text-base font-bold text-primary-foreground shadow-xs hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <Printer className="h-5 w-5" aria-hidden="true" />
                <span>Print Queue Slip</span>
              </button>

              <button
                type="button"
                onClick={() => void finishAndResetKiosk()}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border-2 border-border bg-background px-6 py-2.5 text-base font-bold text-foreground hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                <span>Finish &amp; Clear Screen Now</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5 tabular-nums">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                Auto-clearing screen for the next guest in{" "}
                <strong className="text-foreground">{secondsRemaining}s</strong>
              </span>
              <button
                type="button"
                onClick={() => setSecondsRemaining(60)}
                className="font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                Stay Longer (+60s)
              </button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
