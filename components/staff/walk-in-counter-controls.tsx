"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Megaphone,
  RotateCcw,
  ShieldCheck,
  SkipForward,
} from "lucide-react";
import {
  completeWalkInRequestAction,
  updateWalkInQueueStatusAction,
} from "@/lib/actions/walk-in";
import {
  formatQueueStatus,
  isCertificateServiceType,
  QUEUE_STATUS_BADGE,
} from "@/lib/utils/requests-display";
import { MAX_STAFF_REMARKS_CHARS } from "@/lib/validations/staff";
import type { QueueStatus, ServiceType } from "@/types/database";

interface WalkInCounterControlsProps {
  requestId: string;
  referenceNo: string;
  queueNumber: string;
  queueStatus: QueueStatus;
  serviceType: ServiceType;
}

export function WalkInCounterControls({
  requestId,
  referenceNo,
  queueNumber,
  queueStatus,
  serviceType,
}: WalkInCounterControlsProps): React.ReactElement {
  const router = useRouter();
  const isCertificate = isCertificateServiceType(serviceType);

  const [physicalIdVerified, setPhysicalIdVerified] = React.useState(false);
  const [amountInput, setAmountInput] = React.useState("");
  const [staffRemarks, setStaffRemarks] = React.useState("");
  const [busyAction, setBusyAction] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const handleQueueUpdate = async (
    nextStatus: "waiting" | "now_serving" | "skipped"
  ) => {
    setFeedback(null);
    setBusyAction(nextStatus);
    const res = await updateWalkInQueueStatusAction({
      requestId,
      queueStatus: nextStatus,
    });
    setBusyAction(null);
    setFeedback({
      type: res.success ? "success" : "error",
      message: res.message,
    });
    if (res.success) {
      router.refresh();
    }
  };

  const handleCompleteAtCounter = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();
    setFeedback(null);

    if (isCertificate && !physicalIdVerified) {
      setFeedback({
        type: "error",
        message:
          "Confirm that the visitor's physical government ID was verified at the counter first.",
      });
      return;
    }

    const parsedAmount =
      amountInput.trim() === "" ? null : Number(amountInput.trim());
    if (
      parsedAmount !== null &&
      (!Number.isFinite(parsedAmount) || parsedAmount < 0)
    ) {
      setFeedback({
        type: "error",
        message: "Please enter a valid PHP amount or leave it blank.",
      });
      return;
    }

    setBusyAction("complete");
    const res = await completeWalkInRequestAction({
      requestId,
      physicalIdVerified,
      amountReceived: parsedAmount,
      staffRemarks: staffRemarks.trim() || undefined,
    });
    setBusyAction(null);

    if (!res.success) {
      setFeedback({ type: "error", message: res.message });
      return;
    }

    setFeedback({ type: "success", message: res.message });
    router.refresh();
  };

  return (
    <section
      aria-labelledby="walkin-counter-heading"
      className="space-y-4 rounded-xl border-2 border-primary/30 bg-card p-6 shadow-xs"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
        <div className="space-y-1">
          <p className="text-xs font-bold uppercase tracking-wider text-primary">
            Walk-In Counter Queue · {referenceNo}
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2
              id="walkin-counter-heading"
              className="font-mono text-2xl font-extrabold text-foreground"
            >
              {queueNumber}
            </h2>
            <span
              className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${QUEUE_STATUS_BADGE[queueStatus]}`}
            >
              {formatQueueStatus(queueStatus)}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {queueStatus !== "now_serving" && (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleQueueUpdate("now_serving")}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-primary-foreground hover:opacity-90 disabled:opacity-50"
            >
              {busyAction === "now_serving" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Megaphone className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>Call to Counter (Now Serving)</span>
            </button>
          )}

          {queueStatus !== "skipped" && (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleQueueUpdate("skipped")}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-semibold text-foreground hover:bg-accent disabled:opacity-50"
            >
              <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Skip Queue</span>
            </button>
          )}

          {queueStatus !== "waiting" && (
            <button
              type="button"
              disabled={busyAction !== null}
              onClick={() => void handleQueueUpdate("waiting")}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-semibold text-foreground hover:bg-accent disabled:opacity-50"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Return to Waiting</span>
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={`flex items-start gap-2 rounded-lg border p-3 text-xs font-medium ${
            feedback.type === "error"
              ? "border-destructive/40 bg-destructive/10 text-destructive"
              : "border-success/40 bg-success/10 text-success"
          }`}
        >
          {feedback.type === "error" ? (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      <form onSubmit={handleCompleteAtCounter} className="space-y-4">
        <div className="rounded-lg border border-border bg-muted/30 p-3.5">
          <label className="flex cursor-pointer items-start gap-2.5 text-xs font-semibold text-foreground">
            <input
              type="checkbox"
              checked={physicalIdVerified}
              onChange={(e) => setPhysicalIdVerified(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-input accent-primary"
            />
            <span className="leading-relaxed">
              <ShieldCheck
                className="mr-1 inline h-3.5 w-3.5 text-primary"
                aria-hidden="true"
              />
              {isCertificate
                ? "I have inspected the guest's valid physical ID at the parish counter (required for Walk-In certificates)."
                : "Guest confirmed Mass Intention details at the parish counter."}
            </span>
          </label>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="walkin-counter-amount"
            className="block text-xs font-semibold text-foreground"
          >
            Fee / Stipend Collected at Counter (PHP, Optional)
          </label>
          <input
            id="walkin-counter-amount"
            type="number"
            min="0"
            step="0.01"
            placeholder="0.00 (leave blank if waived)"
            value={amountInput}
            onChange={(e) => setAmountInput(e.target.value)}
            className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="walkin-counter-remarks"
              className="block text-xs font-semibold text-foreground"
            >
              Counter Notes / Remarks (Optional)
            </label>
            <span className="text-xs text-muted-foreground tabular-nums">
              {staffRemarks.length}/{MAX_STAFF_REMARKS_CHARS}
            </span>
          </div>
          <textarea
            id="walkin-counter-remarks"
            rows={2}
            maxLength={MAX_STAFF_REMARKS_CHARS}
            placeholder="Optional counter verification note..."
            value={staffRemarks}
            onChange={(e) => setStaffRemarks(e.target.value)}
            className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>

        <button
          type="submit"
          disabled={busyAction !== null}
          className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-success px-4 py-2.5 text-sm font-semibold text-success-foreground shadow-xs hover:opacity-90 disabled:opacity-50"
        >
          {busyAction === "complete" ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          )}
          <span>Complete &amp; Release at Counter (No QR Needed)</span>
        </button>
      </form>
    </section>
  );
}
