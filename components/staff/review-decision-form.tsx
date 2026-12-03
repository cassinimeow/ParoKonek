"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  RotateCcw,
  XCircle,
  CalendarDays,
  AlertCircle,
  Loader2,
  Clock,
} from "lucide-react";
import {
  startReviewRequestAction,
  submitStaffDecisionAction,
} from "@/lib/actions/staff";
import { MAX_STAFF_REMARKS_CHARS } from "@/lib/validations/staff";
import { DatePickerField } from "@/components/date-picker-field";
import {
  formatReadableDate,
  validateClaimDateForRequest,
  type ClosedDateRule,
  type OfficeHourRule,
} from "@/lib/utils/scheduling";
import {
  formatServiceTypeLabel,
  isCertificateServiceType,
} from "@/lib/utils/requests-display";
import type { RequestStatus, ServiceType } from "@/types/database";

type DecisionTab = "approve" | "return" | "decline";

const CERTIFICATE_RETURN_PRESETS = [
  "Uploaded ID photo is blurry or unreadable. Please re-upload a clear photo.",
  "Supporting document does not match the requester or subject's details.",
] as const;

const MASS_INTENTION_RETURN_PRESETS = [
  "Please clarify or correct the spelling of the name(s) listed in your Mass Intention.",
  "Selected Mass date or schedule needs adjustment. Please choose an available Mass schedule and resubmit.",
] as const;

interface ReviewDecisionFormProps {
  requestId: string;
  currentStatus: RequestStatus;
  serviceType: ServiceType;
  isWalkIn?: boolean;
  todayIso: string;
  earliestClaimDateIso: string;
  defaultClaimDateIso: string;
  upcomingValidDates: string[];
  processingWorkingDays: number;
  officeHours: OfficeHourRule[];
  closedDates: ClosedDateRule[];
  approvalBlockedReason?: string | null;
}

export function ReviewDecisionForm({
  requestId,
  currentStatus,
  serviceType,
  isWalkIn = false,
  todayIso,
  earliestClaimDateIso,
  defaultClaimDateIso,
  upcomingValidDates,
  processingWorkingDays,
  officeHours,
  closedDates,
  approvalBlockedReason = null,
}: ReviewDecisionFormProps): React.ReactElement {
  const router = useRouter();
  const isApproveBlocked = Boolean(approvalBlockedReason);
  const isCertificate = isCertificateServiceType(serviceType);
  const returnPresets = isCertificate
    ? CERTIFICATE_RETURN_PRESETS
    : MASS_INTENTION_RETURN_PRESETS;

  const [decision, setDecision] = React.useState<DecisionTab>(
    isApproveBlocked && !isWalkIn ? "return" : isApproveBlocked ? "decline" : "approve"
  );
  const [claimDate, setClaimDate] = React.useState(defaultClaimDateIso);
  const [staffRemarks, setStaffRemarks] = React.useState("");
  const [startingReview, setStartingReview] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  React.useEffect(() => {
    if (isApproveBlocked) {
      setDecision((prev) => (prev === "approve" ? "return" : prev));
    }
  }, [isApproveBlocked]);

  const disabledClosedDates = React.useMemo(() => {
    const map: Record<string, string> = {};
    for (const item of closedDates) {
      map[item.closed_date] = item.reason || "Parish office closed";
    }
    return map;
  }, [closedDates]);

  const openDaysOfWeek = React.useMemo(() => {
    if (officeHours.length === 0) return undefined;
    return officeHours
      .filter((hour) => hour.is_open)
      .map((hour) => hour.day_of_week);
  }, [officeHours]);

  const dateValidation = React.useMemo(() => {
    if (decision !== "approve") {
      return { valid: true, reason: null };
    }
    return validateClaimDateForRequest({
      claimDateIso: claimDate,
      earliestDateIso: earliestClaimDateIso,
      todayIso,
      officeHours,
      closedDates,
      processingWorkingDays,
    });
  }, [
    claimDate,
    closedDates,
    decision,
    earliestClaimDateIso,
    officeHours,
    processingWorkingDays,
    todayIso,
  ]);

  const handleStartReview = async () => {
    setFeedback(null);
    setStartingReview(true);
    const res = await startReviewRequestAction(requestId);
    setStartingReview(false);

    if (!res.success) {
      setFeedback({ type: "error", message: res.message });
      return;
    }

    setFeedback({ type: "success", message: res.message });
    router.refresh();
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFeedback(null);

    if (decision === "approve" && isApproveBlocked) {
      setFeedback({
        type: "error",
        message:
          approvalBlockedReason ??
          "Rejected documents prevent approval until reversed or re-uploaded.",
      });
      return;
    }

    if (decision === "approve" && !dateValidation.valid) {
      setFeedback({
        type: "error",
        message: dateValidation.reason ?? "Please choose an open claim date.",
      });
      return;
    }

    setSubmitting(true);
    const res = await submitStaffDecisionAction({
      requestId,
      decision,
      claimDate: decision === "approve" ? claimDate : undefined,
      staffRemarks: staffRemarks.trim() || undefined,
    });
    setSubmitting(false);

    if (!res.success) {
      setFeedback({ type: "error", message: res.message });
      return;
    }

    setFeedback({ type: "success", message: res.message });
    router.refresh();
  };

  return (
    <div className="space-y-5 rounded-xl border border-border bg-card p-6 shadow-xs">
      <div className="space-y-1">
        <h2 className="text-lg font-bold tracking-tight">
          Staff Review &amp; Scheduling
        </h2>
        <p className="text-xs text-muted-foreground">
          {isCertificate
            ? "Inspect the form and uploaded documents, then approve with a valid parish claim date, return for document re-upload, or decline with remarks."
            : "Inspect the Mass intention details and schedule, then approve with a valid parish claim date, return for Mass intention updates, or decline with remarks."}
        </p>
      </div>

      {currentStatus === "pending" && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-muted/50 p-3.5">
          <div className="flex items-center gap-2 text-xs text-foreground">
            <Clock className="h-4 w-4 text-primary" aria-hidden="true" />
            <span>
              Request is still <strong>Pending</strong>. Acknowledge it as Under Review before or when deciding.
            </span>
          </div>
          <button
            type="button"
            disabled={startingReview}
            onClick={handleStartReview}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-semibold text-card-foreground transition-colors hover:bg-accent disabled:opacity-60"
          >
            {startingReview && (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            )}
            <span>Mark Under Review</span>
          </button>
        </div>
      )}

      {/* Decision Mode Selector */}
      <div
        role="tablist"
        aria-label="Review decision action"
        className={`grid gap-1.5 rounded-xl border border-border bg-muted/50 p-1 ${
          isWalkIn ? "grid-cols-2" : "grid-cols-3"
        }`}
      >
        <button
          type="button"
          role="tab"
          disabled={isApproveBlocked}
          aria-disabled={isApproveBlocked}
          title={approvalBlockedReason ?? undefined}
          aria-selected={decision === "approve"}
          onClick={() => {
            if (isApproveBlocked) return;
            setDecision("approve");
            setFeedback(null);
          }}
          className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold transition-colors ${
            isApproveBlocked
              ? "cursor-not-allowed bg-muted/60 text-muted-foreground/60 opacity-60"
              : decision === "approve"
              ? "bg-success text-success-foreground shadow-xs"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Approve</span>
        </button>

        {!isWalkIn && (
          <button
            type="button"
            role="tab"
            aria-selected={decision === "return"}
            onClick={() => {
              setDecision("return");
              setFeedback(null);
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold transition-colors ${
              decision === "return"
                ? "bg-warning text-warning-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Return</span>
          </button>
        )}

        <button
          type="button"
          role="tab"
          aria-selected={decision === "decline"}
          onClick={() => {
            setDecision("decline");
            setFeedback(null);
          }}
          className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold transition-colors ${
            decision === "decline"
              ? "bg-destructive text-destructive-foreground shadow-xs"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Decline</span>
        </button>
      </div>

      {isApproveBlocked && approvalBlockedReason && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 p-3 text-xs text-foreground"
        >
          <AlertCircle
            className="mt-0.5 h-4 w-4 shrink-0 text-warning"
            aria-hidden="true"
          />
          <span>{approvalBlockedReason}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {decision === "approve" && (
          <div className="space-y-3 rounded-lg border border-border bg-muted/30 p-4">
            <div className="flex items-start gap-2 text-xs text-muted-foreground">
              <CalendarDays
                className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                aria-hidden="true"
              />
              <div>
                <p className="font-semibold text-foreground">
                  {isCertificateServiceType(serviceType)
                    ? `${formatServiceTypeLabel(serviceType)} Scheduling (${processingWorkingDays} working days processing)`
                    : "Mass Intention Scheduling"}
                </p>
                <p>
                  Earliest valid claim date:{" "}
                  <strong>{formatReadableDate(earliestClaimDateIso)}</strong>
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="claim-date-input"
                className="text-xs font-semibold text-foreground"
              >
                Scheduled Claim Date <span className="text-destructive">*</span>
              </label>
              <DatePickerField
                id="claim-date-input"
                name="claimDate"
                value={claimDate}
                onChange={setClaimDate}
                placeholder="Select scheduled claim date"
                minDateIso={earliestClaimDateIso}
                disabledDates={disabledClosedDates}
                allowedDaysOfWeek={openDaysOfWeek}
                ariaInvalid={!dateValidation.valid}
                ariaDescribedBy={
                  !dateValidation.valid ? "claim-date-validation-error" : undefined
                }
              />
              {!dateValidation.valid && (
                <p
                  id="claim-date-validation-error"
                  className="text-xs font-medium text-destructive"
                >
                  {dateValidation.reason}
                </p>
              )}
            </div>

            {upcomingValidDates.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Quick-Pick Open Dates
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {upcomingValidDates.map((dateIso) => (
                    <button
                      key={dateIso}
                      type="button"
                      onClick={() => setClaimDate(dateIso)}
                      className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                        claimDate === dateIso
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-card text-card-foreground hover:bg-accent"
                      }`}
                    >
                      {formatReadableDate(dateIso)}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <p className="text-[11px] text-muted-foreground">
              Approving issues a QR claim pass valid for 7 working days and notifies the parishioner by email.
            </p>
          </div>
        )}

        {decision === "return" && (
          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Quick Remark Templates
            </p>
            <div className="flex flex-wrap gap-1.5">
              {returnPresets.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setStaffRemarks(preset)}
                  className="rounded-md border border-border bg-muted/50 px-2.5 py-1 text-left text-xs text-foreground transition-colors hover:bg-accent"
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="staff-remarks-input"
              className="text-xs font-semibold text-foreground"
            >
              Staff Remarks{" "}
              {decision === "approve" ? (
                <span className="font-normal text-muted-foreground">(Optional)</span>
              ) : (
                <span className="text-destructive">* (Required)</span>
              )}
            </label>
            <span
              id="staff-remarks-counter"
              aria-live={
                staffRemarks.length >= MAX_STAFF_REMARKS_CHARS - 20
                  ? "polite"
                  : "off"
              }
              className={`text-[11px] font-medium tabular-nums ${
                staffRemarks.length >= MAX_STAFF_REMARKS_CHARS
                  ? "text-destructive"
                  : staffRemarks.length >= MAX_STAFF_REMARKS_CHARS - 20
                  ? "text-warning"
                  : "text-muted-foreground"
              }`}
            >
              {staffRemarks.length}/{MAX_STAFF_REMARKS_CHARS}
            </span>
          </div>
          <textarea
            id="staff-remarks-input"
            rows={3}
            required={decision !== "approve"}
            maxLength={MAX_STAFF_REMARKS_CHARS}
            aria-describedby="staff-remarks-counter"
            value={staffRemarks}
            onChange={(e) =>
              setStaffRemarks(e.target.value.slice(0, MAX_STAFF_REMARKS_CHARS))
            }
            placeholder={
              decision === "approve"
                ? "e.g., Valid ID verified. Please bring your original ID on the claim date."
                : decision === "return"
                ? isCertificate
                  ? "Explain clearly what document or detail the parishioner needs to re-upload..."
                  : "Explain clearly what intention details, names, or Mass schedule the parishioner needs to update..."
                : "State the reason why this request cannot be processed..."
            }
            className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          />
        </div>

        {feedback && (
          <div
            role="alert"
            className={`flex items-start gap-2 rounded-lg border p-3.5 text-xs ${
              feedback.type === "success"
                ? "border-success/40 bg-success/10 text-foreground"
                : "border-destructive/40 bg-destructive/10 text-foreground"
            }`}
          >
            {feedback.type === "success" ? (
              <CheckCircle2
                className="mt-0.5 h-4 w-4 shrink-0 text-success"
                aria-hidden="true"
              />
            ) : (
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0 text-destructive"
                aria-hidden="true"
              />
            )}
            <span>{feedback.message}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={
            submitting ||
            (decision === "approve" &&
              (isApproveBlocked || !dateValidation.valid))
          }
          className={`inline-flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold shadow-xs transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60 ${
            decision === "approve"
              ? "bg-primary text-primary-foreground"
              : decision === "return"
              ? "bg-warning text-warning-foreground"
              : "bg-destructive text-destructive-foreground"
          }`}
        >
          {submitting && (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          )}
          <span>
            {decision === "approve"
              ? "Approve & Assign Claim Date"
              : decision === "return"
              ? "Return Request to Parishioner"
              : "Decline Request"}
          </span>
        </button>
      </form>
    </div>
  );
}
