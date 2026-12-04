"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Accessibility,
  ArrowRight,
  CheckCircle2,
  Loader2,
  LockKeyhole,
  Megaphone,
  Monitor,
  ScanQrCode,
  SkipForward,
  Tablet,
} from "lucide-react";
import {
  activateKioskDeviceAction,
  callNextWalkInAction,
  updateWalkInQueueStatusAction,
} from "@/lib/actions/walk-in";
import {
  formatQueueStatus,
  formatServiceTypeLabel,
  QUEUE_STATUS_BADGE,
} from "@/lib/utils/requests-display";
import type { QueueStatus, RequestStatus, ServiceType } from "@/types/database";

export interface StaffWalkInQueueItem {
  id: string;
  referenceNo: string;
  queueNumber: string;
  queueStatus: QueueStatus;
  submissionChannel?: "online" | "walk_in";
  serviceType: ServiceType;
  status: RequestStatus;
  requesterName: string;
  contactNumber: string | null;
}

interface WalkInQueuePanelProps {
  items: StaffWalkInQueueItem[];
  todayLabel: string;
}

export function WalkInQueuePanel({
  items,
  todayLabel,
}: WalkInQueuePanelProps): React.ReactElement {
  const router = useRouter();
  const [busyKey, setBusyKey] = React.useState<string | null>(null);
  const [showAllQueue, setShowAllQueue] = React.useState(false);
  const [confirmDeviceMode, setConfirmDeviceMode] = React.useState<
    "kiosk" | "tv" | null
  >(null);
  const [feedback, setFeedback] = React.useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const handleActivateDevice = async (mode: "kiosk" | "tv") => {
    setFeedback(null);
    setBusyKey(`device-${mode}`);
    const res = await activateKioskDeviceAction(mode);

    if (!res.success || !res.redirectTo) {
      setBusyKey(null);
      setConfirmDeviceMode(null);
      setFeedback({
        type: "error",
        message: res.message,
      });
      return;
    }

    window.location.assign(res.redirectTo);
  };

  const nowServingItems = items.filter((i) => i.queueStatus === "now_serving");
  const waitingItems = items.filter((i) => i.queueStatus === "waiting");
  const completedCount = items.filter((i) => i.queueStatus === "completed").length;
  const activeList = items.filter(
    (i) => i.queueStatus === "now_serving" || i.queueStatus === "waiting"
  );

  const handleCallNext = async () => {
    setFeedback(null);
    setBusyKey("call-next");
    const res = await callNextWalkInAction();
    setBusyKey(null);
    setFeedback({
      type: res.success ? "success" : "error",
      message: res.message,
    });
    if (res.success) {
      router.refresh();
    }
  };

  const handleQueueAction = async (
    requestId: string,
    queueStatus: "waiting" | "now_serving" | "skipped"
  ) => {
    setFeedback(null);
    setBusyKey(`${requestId}-${queueStatus}`);
    const res = await updateWalkInQueueStatusAction({ requestId, queueStatus });
    setBusyKey(null);
    setFeedback({
      type: res.success ? "success" : "error",
      message: res.message,
    });
    if (res.success) {
      router.refresh();
    }
  };

  return (
    <section
      aria-labelledby="walkin-queue-panel-heading"
      className="space-y-4 rounded-lg border border-border bg-card p-6"
    >
      <div className="flex flex-col justify-between gap-4 border-b border-border pb-4 sm:flex-row sm:items-center">
        <div className="space-y-1">
          <h2
            id="walkin-queue-panel-heading"
            className="text-lg font-bold text-foreground"
          >
            Parish Office Counter Queue
          </h2>
          <p className="text-xs text-muted-foreground">
            {todayLabel} · First-come, first-served across Walk-In (W-) &amp; Online Claims
            (C-) · {nowServingItems.length} Now Serving ·{" "}
            {waitingItems.length} Waiting · {completedCount} Served Today
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busyKey !== null || waitingItems.length === 0}
            onClick={() => void handleCallNext()}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-xs transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
          >
            {busyKey === "call-next" ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Megaphone className="h-4 w-4" aria-hidden="true" />
            )}
            <span>Call Next Waiting</span>
          </button>

          <Link
            href="/queue-display"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-background px-3.5 text-xs font-semibold text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Monitor className="h-4 w-4 text-primary" aria-hidden="true" />
            <span>Open TV Display</span>
          </Link>

          <Link
            href="/walk-in"
            className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-border bg-background px-3.5 text-xs font-semibold text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Accessibility
              className="h-4 w-4 text-primary"
              aria-hidden="true"
            />
            <span>Open Walk-In Form</span>
          </Link>
        </div>
      </div>

      {/* Dedicated Parish Office Device Provisioning */}
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-muted/30 p-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2.5 text-xs">
          <LockKeyhole
            className="mt-0.5 h-4 w-4 shrink-0 text-primary"
            aria-hidden="true"
          />
          <div className="space-y-0.5">
            <p className="font-semibold text-foreground">
              Dedicated Parish Office Tablet / TV Setup
            </p>
            <p className="text-muted-foreground">
              Public visitors on the main portal cannot see Walk-In mode. Lock a
              shared office tablet or counter monitor here until midnight (signs
              out your staff session automatically).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {confirmDeviceMode ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-foreground">
                {confirmDeviceMode === "kiosk"
                  ? "Sign out staff & lock this device as Kiosk?"
                  : "Sign out staff & lock this device as TV?"}
              </span>
              <button
                type="button"
                disabled={busyKey !== null}
                onClick={() => void handleActivateDevice(confirmDeviceMode)}
                className="inline-flex h-8 items-center rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
              >
                {busyKey === `device-${confirmDeviceMode}`
                  ? "Activating..."
                  : "Confirm & Lock"}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeviceMode(null)}
                className="inline-flex h-8 items-center rounded-lg border border-border bg-background px-2.5 text-xs font-semibold text-foreground hover:bg-accent"
              >
                Cancel
              </button>
            </div>
          ) : (
            <>
              <button
                type="button"
                disabled={busyKey !== null}
                onClick={() => setConfirmDeviceMode("kiosk")}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-primary/40 bg-secondary/50 px-3 text-xs font-semibold text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
              >
                <Tablet className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                <span>Activate Kiosk on This Device</span>
              </button>
              <button
                type="button"
                disabled={busyKey !== null}
                onClick={() => setConfirmDeviceMode("tv")}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-semibold text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
              >
                <Monitor className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                <span>Lock as Office TV</span>
              </button>
            </>
          )}
        </div>
      </div>

      {feedback && (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={`flex items-center gap-2 rounded-lg border px-3.5 py-2.5 text-xs font-medium ${
            feedback.type === "error"
              ? "border-destructive/40 bg-destructive/10 text-destructive"
              : "border-success/40 bg-success/10 text-success"
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{feedback.message}</span>
        </div>
      )}

      {activeList.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-muted/20 p-6 text-center text-sm text-muted-foreground">
          No active queue numbers waiting right now. Walk-in visitors and
          checked-in online claims appear here automatically in arrival order.
        </div>
      ) : (
        <div className="space-y-3">
          <div className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-background">
            {(showAllQueue ? activeList : activeList.slice(0, 6)).map((item) => {
              const isOnlineClaim = item.submissionChannel === "online";
              return (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-3 p-4"
              >
                <div className="flex flex-wrap items-center gap-3">
                  <span className="inline-flex min-w-20 items-center justify-center rounded-md bg-primary/10 px-3 py-1.5 font-mono text-base font-extrabold text-primary tabular-nums">
                    {item.queueNumber}
                  </span>
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-foreground">
                        {item.requesterName}
                      </span>
                      <span
                        className={`inline-flex rounded-md px-2.5 py-0.5 text-xs font-semibold ${QUEUE_STATUS_BADGE[item.queueStatus]}`}
                      >
                        {formatQueueStatus(item.queueStatus)}
                      </span>
                      <span
                        className={`inline-flex rounded-md px-2 py-0.5 text-xs font-semibold ${
                          isOnlineClaim
                            ? "bg-info/15 text-info"
                            : "bg-secondary text-secondary-foreground"
                        }`}
                      >
                        {isOnlineClaim ? "Online Claim" : "Walk-In"}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {formatServiceTypeLabel(item.serviceType)} ·{" "}
                      <span className="font-mono">{item.referenceNo}</span>
                      {item.contactNumber ? ` · ${item.contactNumber}` : ""}
                    </p>
                  </div>
                </div>

              <div className="flex flex-wrap items-center gap-2">
                {item.queueStatus !== "now_serving" && (
                  <button
                    type="button"
                    disabled={busyKey !== null}
                    onClick={() => void handleQueueAction(item.id, "now_serving")}
                    className="inline-flex h-8 items-center gap-1 rounded-lg bg-primary px-2.5 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
                  >
                    <Megaphone className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Call</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={busyKey !== null}
                  onClick={() => void handleQueueAction(item.id, "skipped")}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-card px-2.5 text-xs font-semibold text-foreground hover:bg-accent disabled:opacity-50"
                >
                  <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Skip</span>
                </button>

                {isOnlineClaim ? (
                  <Link
                    href={`/staff/scanner?code=${encodeURIComponent(item.referenceNo)}`}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-primary/30 bg-secondary/40 px-2.5 text-xs font-semibold text-foreground hover:bg-accent"
                  >
                    <ScanQrCode className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                    <span>Scan &amp; Claim QR</span>
                  </Link>
                ) : (
                  <Link
                    href={`/staff/requests/${item.id}`}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-primary/30 bg-secondary/40 px-2.5 text-xs font-semibold text-foreground hover:bg-accent"
                  >
                    <span>Verify &amp; Complete</span>
                    <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </Link>
                )}
              </div>
            </div>
            );
          })}
          </div>

          {activeList.length > 6 && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setShowAllQueue((prev) => !prev)}
                className="inline-flex h-9 items-center rounded-lg border border-border bg-background px-3 text-xs font-semibold text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {showAllQueue
                  ? "Show first 6"
                  : `Show all (${activeList.length})`}
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
