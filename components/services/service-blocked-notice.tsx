import Link from "next/link";
import { AlertCircle, ArrowLeft, Info, Ticket } from "lucide-react";
import type { RequestStatus } from "@/types/database";

const ACTIVE_STATUS_LABELS: Partial<Record<RequestStatus, string>> = {
  pending: "Pending Review",
  under_review: "Under Review",
  returned: "Returned for Action",
  approved: "Approved — Ready for Claim",
};

interface ServiceBlockedNoticeProps {
  variant: "paused" | "active_request";
  title: string;
  description: string;
  referenceNo?: string;
  status?: RequestStatus;
}

export function ServiceBlockedNotice({
  variant,
  title,
  description,
  referenceNo,
  status,
}: ServiceBlockedNoticeProps): React.ReactElement {
  const isPaused = variant === "paused";
  const statusLabel = status ? ACTIVE_STATUS_LABELS[status] ?? status : null;

  return (
    <div
      className={`space-y-4 rounded-2xl border bg-card p-6 shadow-xs ${
        isPaused ? "border-warning/30" : "border-primary/30"
      }`}
    >
      <div className="flex items-start gap-3">
        {isPaused ? (
          <AlertCircle
            className="mt-0.5 h-5 w-5 shrink-0 text-warning"
            aria-hidden="true"
          />
        ) : (
          <Info
            className="mt-0.5 h-5 w-5 shrink-0 text-primary"
            aria-hidden="true"
          />
        )}
        <div className="space-y-1.5">
          <h2 className="text-base font-bold text-foreground">{title}</h2>
          <p className="text-sm text-muted-foreground">{description}</p>
          {referenceNo && statusLabel && (
            <p className="pt-1 text-xs font-medium text-foreground">
              Active Reference:{" "}
              <span className="font-mono font-semibold">{referenceNo}</span> ·{" "}
              <span className="text-primary">{statusLabel}</span>
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        {!isPaused && (
          <Link
            href="/ticket"
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-semibold text-primary-foreground shadow-xs hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <Ticket className="h-3.5 w-3.5" aria-hidden="true" />
            <span>View My Ticket &amp; Status</span>
          </Link>
        )}
        <Link
          href="/services"
          className={`inline-flex h-10 items-center gap-1.5 rounded-lg px-4 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
            isPaused
              ? "bg-primary text-primary-foreground shadow-xs hover:bg-primary/90"
              : "border border-border bg-background text-foreground hover:bg-muted"
          }`}
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Return to Services</span>
        </Link>
      </div>
    </div>
  );
}
