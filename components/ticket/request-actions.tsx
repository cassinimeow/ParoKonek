"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Upload, XCircle, Loader2, AlertCircle } from "lucide-react";
import {
  cancelPendingRequestAction,
  resubmitReturnedDocumentAction,
} from "@/lib/actions/requests";
import { validateDocumentFile } from "@/lib/validations/requests";

export function CancelPendingButton({
  requestId,
}: {
  requestId: string;
}): React.ReactElement {
  const router = useRouter();
  const [confirming, setConfirming] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const handleCancel = async () => {
    setLoading(true);
    setError(null);
    const res = await cancelPendingRequestAction(requestId);
    setLoading(false);
    if (!res.success) {
      setError(res.message);
      setConfirming(false);
      return;
    }
    router.refresh();
  };

  return (
    <div className="space-y-2">
      {error && (
        <p role="alert" className="text-xs text-destructive flex items-center gap-1.5">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}
      {confirming ? (
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3">
          <p className="text-xs font-semibold text-foreground">
            Cancel this pending request? You can submit a new one anytime.
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={loading}
              onClick={() => void handleCancel()}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-md bg-destructive px-3 py-1.5 text-xs font-semibold text-destructive-foreground transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60"
            >
              {loading && (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              )}
              <span>{loading ? "Cancelling..." : "Confirm Cancel"}</span>
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => setConfirming(false)}
              className="inline-flex min-h-9 items-center rounded-md border border-border bg-background px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              Keep Request
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          disabled={loading}
          onClick={() => setConfirming(true)}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-destructive/40 bg-destructive/10 px-3.5 py-2 text-xs font-semibold text-destructive transition-colors hover:bg-destructive/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60"
        >
          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Cancel Pending Request</span>
        </button>
      )}
    </div>
  );
}

export function ResubmitDocumentForm({
  requestId,
}: {
  requestId: string;
}): React.ReactElement {
  const router = useRouter();
  const [file, setFile] = React.useState<File | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!file) {
      setError("Please select a replacement file (JPG, PNG, or PDF).");
      return;
    }
    const validationErr = validateDocumentFile(file);
    if (validationErr) {
      setError(validationErr);
      return;
    }

    setLoading(true);
    setError(null);
    const formData = new FormData();
    formData.set("requestId", requestId);
    formData.set("document", file);

    try {
      const res = await resubmitReturnedDocumentAction(formData);
      if (!res.success) {
        setError(res.message);
        return;
      }

      router.refresh();
    } catch {
      setError(
        "Upload failed before reaching the server. Please make sure your file is 5 MB or smaller and try again."
      );
    } finally {
      setLoading(false);
    }
  };

  const inputId = `resubmit-document-${requestId}`;
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  const describedBy = error ? `${hintId} ${errorId}` : hintId;

  const formatFileSize = (bytes: number): string => {
    if (bytes >= 1024 * 1024) {
      return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    }
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-3 rounded-lg border border-warning/40 bg-warning/10 p-4"
    >
      <div className="space-y-1">
        <label
          htmlFor={inputId}
          className="block text-xs font-semibold text-warning"
        >
          Action Needed: Upload Replacement Document
        </label>
        <p id={hintId} className="text-xs text-muted-foreground">
          Accepted formats: JPG, PNG, or PDF (max 5 MB).
        </p>
      </div>
      <input
        id={inputId}
        name="document"
        type="file"
        accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
        aria-describedby={describedBy}
        aria-invalid={error ? true : undefined}
        onChange={(e) => {
          const picked = e.target.files?.[0] ?? null;
          if (!picked) {
            setError(null);
            setFile(null);
            return;
          }
          const validationErr = validateDocumentFile(picked);
          if (validationErr) {
            setFile(null);
            setError(validationErr);
            return;
          }
          setError(null);
          setFile(picked);
        }}
        className="block w-full text-xs text-muted-foreground file:mr-3 file:rounded-md file:border-0 file:bg-primary file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      />
      {file && !error && (
        <p className="text-xs font-medium text-foreground">
          Selected: <span className="font-mono">{file.name}</span> (
          {formatFileSize(file.size)})
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={loading}
        className="inline-flex min-h-9 items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-60"
      >
        {loading ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
        ) : (
          <Upload className="h-3.5 w-3.5" aria-hidden="true" />
        )}
        <span>{loading ? "Uploading..." : "Re-upload & Resubmit"}</span>
      </button>
    </form>
  );
}

