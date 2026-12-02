"use client";

import * as React from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  FileText,
  ExternalLink,
  CheckCircle2,
  XCircle,
  RotateCcw,
  AlertCircle,
  Loader2,
  ShieldCheck,
} from "lucide-react";
import { reviewDocumentAction } from "@/lib/actions/staff";
import { MAX_DOCUMENT_REMARKS_CHARS } from "@/lib/validations/staff";
import {
  formatFileSize,
  formatManilaTimestamp,
  formatRequestStatus,
} from "@/lib/utils/requests-display";
import type { DocumentReviewStatus } from "@/types/database";

export interface StaffDocumentItem {
  id: string;
  requestId: string;
  label: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  reviewStatus: DocumentReviewStatus;
  remarks: string | null;
  uploadedAt: string;
  signedUrl: string | null;
}

const DOC_STATUS_BADGE: Record<DocumentReviewStatus, string> = {
  pending: "bg-secondary text-secondary-foreground",
  accepted: "bg-success/15 text-success",
  rejected: "bg-destructive/15 text-destructive",
};

export function DocumentReviewCard({
  doc,
  canReview,
  isLatest = false,
  showUploadOrderBadge = false,
}: {
  doc: StaffDocumentItem;
  canReview: boolean;
  isLatest?: boolean;
  showUploadOrderBadge?: boolean;
}): React.ReactElement {
  const router = useRouter();
  const [remarks, setRemarks] = React.useState(doc.remarks ?? "");
  const [submitting, setSubmitting] =
    React.useState<DocumentReviewStatus | null>(null);
  const [feedback, setFeedback] = React.useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  React.useEffect(() => {
    setRemarks(doc.remarks ?? "");
  }, [doc.remarks]);

  const handleReview = async (status: DocumentReviewStatus) => {
    setFeedback(null);
    setSubmitting(status);
    const res = await reviewDocumentAction({
      documentId: doc.id,
      requestId: doc.requestId,
      reviewStatus: status,
      remarks: remarks.trim() || undefined,
    });
    setSubmitting(null);

    if (!res.success) {
      setFeedback({ type: "error", message: res.message });
      return;
    }

    setFeedback({ type: "success", message: res.message });
    router.refresh();
  };

  const isImage =
    doc.mimeType === "image/jpeg" || doc.mimeType === "image/png";
  const isPdf = doc.mimeType === "application/pdf";

  return (
    <div className="space-y-4 rounded-xl border border-border bg-card p-5 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <FileText className="h-4 w-4 text-primary" aria-hidden="true" />
            <h3 className="text-sm font-bold text-card-foreground">
              {doc.label}
            </h3>
            {showUploadOrderBadge && (
              <span
                className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                  isLatest
                    ? "bg-primary/15 text-primary"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                {isLatest ? "Latest Upload" : "Earlier Upload"}
              </span>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            {doc.fileName} · {formatFileSize(doc.sizeBytes)} · Uploaded{" "}
            {formatManilaTimestamp(doc.uploadedAt)}
          </p>
        </div>

        <span
          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${DOC_STATUS_BADGE[doc.reviewStatus]}`}
        >
          {formatRequestStatus(doc.reviewStatus)}
        </span>
      </div>

      {/* Private Signed Preview */}
      {doc.signedUrl ? (
        <div className="space-y-2">
          {isImage && (
            <div className="relative overflow-hidden rounded-lg border border-border bg-muted/40">
              <Image
                src={doc.signedUrl}
                alt={`${doc.label} — ${doc.fileName}`}
                width={900}
                height={600}
                unoptimized
                className="max-h-96 w-full object-contain"
              />
            </div>
          )}

          {isPdf && (
            <div className="overflow-hidden rounded-lg border border-border bg-muted/40">
              <iframe
                src={doc.signedUrl}
                title={doc.fileName}
                className="h-80 w-full"
              />
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck
                className="h-3.5 w-3.5 text-success"
                aria-hidden="true"
              />
              <span>Private signed link expires in 5 minutes (RA 10173)</span>
            </span>

            <a
              href={doc.signedUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
            >
              <span>Open Full Document</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
        </div>
      ) : (
        <div className="rounded-lg border border-dashed border-border bg-muted/30 p-4 text-xs text-muted-foreground">
          Unable to generate signed preview link for this document.
        </div>
      )}

      {canReview && (
        <div className="space-y-3 border-t border-border pt-4">
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor={`doc-remarks-${doc.id}`}
                className="text-xs font-semibold text-foreground"
              >
                Document Note (Optional)
              </label>
              <span
                id={`doc-remarks-counter-${doc.id}`}
                aria-live={
                  remarks.length >= MAX_DOCUMENT_REMARKS_CHARS - 20
                    ? "polite"
                    : "off"
                }
                className={`text-[11px] font-medium tabular-nums ${
                  remarks.length >= MAX_DOCUMENT_REMARKS_CHARS
                    ? "text-destructive"
                    : remarks.length >= MAX_DOCUMENT_REMARKS_CHARS - 20
                    ? "text-warning"
                    : "text-muted-foreground"
                }`}
              >
                {remarks.length}/{MAX_DOCUMENT_REMARKS_CHARS}
              </span>
            </div>
            <input
              id={`doc-remarks-${doc.id}`}
              type="text"
              maxLength={MAX_DOCUMENT_REMARKS_CHARS}
              aria-describedby={`doc-remarks-counter-${doc.id}`}
              value={remarks}
              onChange={(e) =>
                setRemarks(e.target.value.slice(0, MAX_DOCUMENT_REMARKS_CHARS))
              }
              placeholder="e.g., ID clearly matches requester name"
              className="w-full rounded-lg border border-input bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={submitting !== null}
              aria-pressed={doc.reviewStatus === "accepted"}
              onClick={() => void handleReview("accepted")}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-ring ${
                doc.reviewStatus === "accepted"
                  ? "border-success bg-success text-success-foreground shadow-xs"
                  : "border-success/40 bg-success/10 text-success hover:bg-success/20"
              }`}
            >
              {submitting === "accepted" ? (
                <Loader2
                  className="h-3.5 w-3.5 animate-spin"
                  aria-hidden="true"
                />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>Accept Document</span>
            </button>

            <button
              type="button"
              disabled={submitting !== null}
              aria-pressed={doc.reviewStatus === "rejected"}
              onClick={() => void handleReview("rejected")}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-ring ${
                doc.reviewStatus === "rejected"
                  ? "border-destructive bg-destructive text-destructive-foreground shadow-xs"
                  : "border-destructive/40 bg-destructive/10 text-destructive hover:bg-destructive/20"
              }`}
            >
              {submitting === "rejected" ? (
                <Loader2
                  className="h-3.5 w-3.5 animate-spin"
                  aria-hidden="true"
                />
              ) : (
                <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>Reject Document</span>
            </button>

            {doc.reviewStatus !== "pending" && (
              <button
                type="button"
                disabled={submitting !== null}
                onClick={() => void handleReview("pending")}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-accent disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-ring"
              >
                {submitting === "pending" ? (
                  <Loader2
                    className="h-3.5 w-3.5 animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>Reset to Pending</span>
              </button>
            )}
          </div>

          <p className="text-[11px] text-muted-foreground">
            Document decisions are reversible while the request is under review.
          </p>
        </div>
      )}

      {!canReview && doc.remarks && (
        <p className="border-t border-border pt-3 text-xs text-muted-foreground">
          <strong>Staff Note:</strong> {doc.remarks}
        </p>
      )}

      {feedback && (
        <div
          role="alert"
          className={`flex items-start gap-2 rounded-lg border p-3 text-xs ${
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
    </div>
  );
}
