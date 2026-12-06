"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Clock,
  Maximize2,
  Minimize2,
  Users,
  Volume2,
} from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { deactivateKioskDeviceAction } from "@/lib/actions/walk-in";
import { PARISH_INFO } from "@/lib/constants/parish";
import { formatServiceTypeLabel } from "@/lib/utils/requests-display";
import type { QueueStatus, RequestStatus, ServiceType } from "@/types/database";

export interface PublicQueueDisplayEntry {
  requestId: string;
  queueNumber: string;
  queueSeq: number;
  serviceType: ServiceType;
  requestStatus: RequestStatus;
  queueStatus: QueueStatus;
  calledAt: string | null;
}

interface QueueDisplayBoardProps {
  entries: PublicQueueDisplayEntry[];
  todayReadable: string;
  officeHoursSummary: string;
  isLockedTvMode?: boolean;
  canOpenKiosk?: boolean;
}

function formatManilaClock(): string {
  return new Intl.DateTimeFormat("en-PH", {
    timeZone: "Asia/Manila",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  }).format(new Date());
}

export function QueueDisplayBoard({
  entries,
  todayReadable,
  officeHoursSummary,
  isLockedTvMode = false,
  canOpenKiosk = false,
}: QueueDisplayBoardProps): React.ReactElement {
  const router = useRouter();
  const [clockLabel, setClockLabel] = React.useState("--:--:--");
  const [isFullscreen, setIsFullscreen] = React.useState(false);
  const [confirmExitTv, setConfirmExitTv] = React.useState(false);
  const [exitingTv, setExitingTv] = React.useState(false);
  const [justCalledFlash, setJustCalledFlash] = React.useState(false);
  const lastPrimaryQueueRef = React.useRef<string | null>(null);

  const handleExitTvMode = async () => {
    setExitingTv(true);
    await deactivateKioskDeviceAction();
    window.location.assign("/");
  };

  React.useEffect(() => {
    setClockLabel(formatManilaClock());
    const tick = window.setInterval(() => {
      setClockLabel(formatManilaClock());
    }, 1000);
    return () => window.clearInterval(tick);
  }, []);

  // Periodic fallback refresh alongside RealtimeRefreshSync
  React.useEffect(() => {
    const refreshTimer = window.setInterval(() => {
      router.refresh();
    }, 30000);
    return () => window.clearInterval(refreshTimer);
  }, [router]);

  React.useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    if (typeof document === "undefined") return;
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen denial on restricted kiosks
    }
  };

  const nowServing = entries
    .filter((entry) => entry.queueStatus === "now_serving")
    .sort((a, b) =>
      (b.calledAt ?? "").localeCompare(a.calledAt ?? "") || a.queueSeq - b.queueSeq
    );

  const primaryServing = nowServing[0] ?? null;
  const alsoServing = nowServing.slice(1, 5);
  const waiting = entries
    .filter((entry) => entry.queueStatus === "waiting")
    .sort((a, b) => a.queueSeq - b.queueSeq);
  const completedToday = entries.filter(
    (entry) => entry.queueStatus === "completed"
  ).length;

  const primaryQueueKey = primaryServing?.queueNumber ?? null;
  React.useEffect(() => {
    if (
      primaryQueueKey &&
      lastPrimaryQueueRef.current &&
      lastPrimaryQueueRef.current !== primaryQueueKey
    ) {
      setJustCalledFlash(true);
      const t = window.setTimeout(() => setJustCalledFlash(false), 3000);
      lastPrimaryQueueRef.current = primaryQueueKey;
      return () => window.clearTimeout(t);
    }
    lastPrimaryQueueRef.current = primaryQueueKey;
  }, [primaryQueueKey]);

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      {/* TV Monitor Header Bar */}
      <header className="border-b-2 border-gold bg-brand px-6 py-4 text-brand-foreground">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <Image
              src="/parokonek-logo.jpg"
              alt="ParoKonek Logo"
              width={48}
              height={48}
              className="h-12 w-12 rounded-md border border-border bg-white object-cover"
            />
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-gold">
                {PARISH_INFO.systemName} · Parish Office Queue Monitor
              </p>
              <h1 className="font-display text-xl font-bold tracking-tight sm:text-2xl">
                {PARISH_INFO.name}
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-4 py-2 text-right text-card-foreground">
              <Clock className="h-5 w-5 text-primary" aria-hidden="true" />
              <div>
                <p className="font-mono text-lg font-extrabold tabular-nums">
                  {clockLabel}
                </p>
                <p className="text-xs font-medium text-muted-foreground">
                  {todayReadable}
                </p>
              </div>
            </div>

            <ThemeToggle />

            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              aria-label={
                isFullscreen ? "Exit fullscreen display" : "Enter fullscreen display"
              }
              className="inline-flex h-10 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-xs font-semibold text-card-foreground hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {isFullscreen ? (
                <Minimize2 className="h-4 w-4 text-primary" aria-hidden="true" />
              ) : (
                <Maximize2 className="h-4 w-4 text-primary" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">
                {isFullscreen ? "Exit Fullscreen" : "Fullscreen"}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Main 16:9 Split Board */}
      <main
        id="main-content"
        tabIndex={-1}
        className="pk-page-settle mx-auto grid w-full max-w-7xl flex-1 gap-6 px-6 py-6 focus:outline-none lg:grid-cols-12"
      >
        {/* Left: NOW SERVING Hero Panel */}
        <section
          aria-live="polite"
          aria-labelledby="now-serving-heading"
          className={`flex flex-col justify-between rounded-xl border-2 bg-card p-8 transition-colors duration-300 lg:col-span-7 ${
            justCalledFlash ? "border-gold" : "border-primary"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <h2
              id="now-serving-heading"
              className="inline-flex items-center gap-2.5 text-lg font-extrabold uppercase tracking-widest text-primary sm:text-xl"
            >
              <Volume2 className="h-6 w-6" aria-hidden="true" />
              <span>Now Serving</span>
            </h2>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-2 rounded-md border border-success/35 bg-success/10 px-2.5 py-1 text-xs font-bold text-success sm:text-sm">
                <span
                  key={primaryQueueKey ?? "idle"}
                  className="pk-live-dot"
                  aria-hidden="true"
                />
                <span>Live</span>
              </span>
              <span className="rounded-md bg-secondary px-3 py-1 text-xs font-bold text-secondary-foreground sm:text-sm">
                Parish Office Counter
              </span>
            </div>
          </div>

          {primaryServing ? (
            <div
              key={primaryServing.queueNumber}
              className="pk-tv-callout my-auto space-y-4 py-8 text-center"
            >
              <div className="flex justify-center">
                <span
                  className={`inline-flex rounded-md px-3.5 py-1 text-xs font-bold uppercase tracking-wider sm:text-sm ${
                    primaryServing.queueNumber.startsWith("C-")
                      ? "bg-info/15 text-info"
                      : "bg-secondary text-secondary-foreground"
                  }`}
                >
                  {primaryServing.queueNumber.startsWith("C-")
                    ? "Online Claim"
                    : "Walk-In Request"}
                </span>
              </div>
              <p className="font-mono text-7xl font-black tracking-tight tabular-nums text-primary sm:text-8xl lg:text-9xl">
                {primaryServing.queueNumber}
              </p>
              <p className="font-display text-2xl font-bold text-foreground sm:text-3xl lg:text-4xl">
                {formatServiceTypeLabel(primaryServing.serviceType)}
              </p>
              <p className="mx-auto max-w-lg rounded-lg bg-accent/70 px-4 py-3 text-sm font-semibold text-accent-foreground sm:text-base lg:text-lg">
                {primaryServing.queueNumber.startsWith("C-")
                  ? "Please proceed to the parish counter and present your QR pass and valid physical ID."
                  : "Please proceed to the parish counter and present a valid physical ID."}
              </p>
            </div>
          ) : (
            <div className="my-auto space-y-3 py-12 text-center">
              <p className="font-mono text-5xl font-black text-muted-foreground sm:text-6xl">
                — — —
              </p>
              <p className="font-display text-xl font-bold text-foreground sm:text-2xl">
                Ready for Counter Visitors
              </p>
              <p className="text-sm text-muted-foreground sm:text-base">
                {waiting.length > 0
                  ? "Staff will call the next waiting queue number shortly."
                  : "Walk-in visitors and online claim check-ins appear here in arrival order."}
              </p>
            </div>
          )}

          {alsoServing.length > 0 && (
            <div className="border-t border-border pt-4">
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground sm:text-sm">
                Also Being Assisted
              </p>
              <div className="flex flex-wrap gap-2">
                {alsoServing.map((entry) => (
                  <div
                    key={entry.requestId}
                    className="inline-flex items-center gap-2 rounded-lg border border-primary/30 bg-secondary/40 px-3.5 py-2"
                  >
                    <span className="font-mono text-xl font-extrabold text-primary">
                      {entry.queueNumber}
                    </span>
                    <span className="text-sm font-semibold text-foreground">
                      {formatServiceTypeLabel(entry.serviceType)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Right: UP NEXT + KPI Counters */}
        <div className="flex flex-col gap-6 lg:col-span-5">
          {/* Waiting & Served KPIs */}
          <div className="grid grid-cols-2 gap-4">
            <div className="rounded-xl border border-border bg-card p-5">
              <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground sm:text-sm">
                <Users className="h-4 w-4 text-primary" aria-hidden="true" />
                <span>Waiting</span>
              </p>
              <p className="mt-2 font-mono text-4xl font-black text-foreground tabular-nums lg:text-5xl">
                {waiting.length}
              </p>
            </div>

            <div className="rounded-xl border border-border bg-card p-5">
              <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted-foreground sm:text-sm">
                <CheckCircle2
                  className="h-4 w-4 text-success"
                  aria-hidden="true"
                />
                <span>Served Today</span>
              </p>
              <p className="mt-2 font-mono text-4xl font-black text-success tabular-nums lg:text-5xl">
                {completedToday}
              </p>
            </div>
          </div>

          {/* UP NEXT List */}
          <section
            aria-labelledby="up-next-heading"
            className="flex flex-1 flex-col rounded-xl border border-border bg-card p-6"
          >
            <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
              <h2
                id="up-next-heading"
                className="text-base font-extrabold uppercase tracking-wider text-foreground sm:text-lg"
              >
                Up Next
              </h2>
              <span className="text-xs font-medium text-muted-foreground sm:text-sm">
                Next {Math.min(waiting.length, 6)} in line
              </span>
            </div>

            {waiting.length === 0 ? (
              <div className="my-auto py-10 text-center text-base text-muted-foreground">
                No waiting walk-in numbers in line right now.
              </div>
            ) : (
              <ul className="mt-4 space-y-2.5">
                {waiting.slice(0, 6).map((entry, idx) => (
                  <li
                    key={entry.requestId}
                    className="flex items-center justify-between gap-3 rounded-lg border border-border bg-background px-4 py-3"
                  >
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-bold text-muted-foreground tabular-nums">
                        #{idx + 1}
                      </span>
                      <span className="font-mono text-2xl font-black tabular-nums text-primary lg:text-3xl">
                        {entry.queueNumber}
                      </span>
                      <span
                        className={`hidden rounded-md px-2 py-0.5 text-xs font-semibold sm:inline-flex ${
                          entry.queueNumber.startsWith("C-")
                            ? "bg-info/15 text-info"
                            : "bg-secondary text-secondary-foreground"
                        }`}
                      >
                        {entry.queueNumber.startsWith("C-")
                          ? "Online Claim"
                          : "Walk-In"}
                      </span>
                    </div>
                    <span className="text-right text-base font-semibold text-foreground lg:text-lg">
                      {formatServiceTypeLabel(entry.serviceType)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </main>

      {/* Office Hours Footer */}
      <footer className="border-t border-border bg-card px-6 py-3.5">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
          <span>
            <strong className="text-foreground">Parish Office Hours:</strong>{" "}
            {officeHoursSummary}
          </span>
          <div className="flex flex-wrap items-center gap-4">
            <span>Walk-In Queue resets daily at 12:00 AM (Manila Time)</span>
            {canOpenKiosk && (
              <Link
                href="/walk-in"
                className="font-semibold text-primary hover:underline"
              >
                Walk-In Kiosk
              </Link>
            )}
            {isLockedTvMode && (
              <span className="inline-flex items-center gap-2">
                {confirmExitTv ? (
                  <>
                    <button
                      type="button"
                      disabled={exitingTv}
                      onClick={() => void handleExitTvMode()}
                      className="rounded-md bg-destructive px-2.5 py-1 text-xs font-semibold text-destructive-foreground hover:opacity-90"
                    >
                      {exitingTv ? "Locking..." : "Confirm Exit TV Mode"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmExitTv(false)}
                      className="rounded-md border border-border px-2.5 py-1 text-xs font-semibold text-foreground hover:bg-accent"
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmExitTv(true)}
                    className="font-medium text-muted-foreground hover:text-foreground hover:underline"
                  >
                    Exit TV Mode
                  </button>
                )}
              </span>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}
