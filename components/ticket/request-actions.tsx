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
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const handleCancel = async () => {
    setLoading(true);
    setError(null);
    const res = await cancelPendingRequestAction(requestId);
    setLoading(false);
    if (!res.success) {
      setError(res.message);
      return;
    }
    router.refresh();
  };

  return (
    <div className="space-y-2">
      {error && (
        <p className="text-xs text-destructive flex items-center gap-1.5">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}
      <button
        type="button"
        disabled={loading}
        onClick={handleCancel}
        className="inline-flex items-center gap-1.5 rounded-lg border border-destructive/40 bg-destructive/10 px-3.5 py-2 text-xs font-semibold text-destructive transition-colors hover:bg-destructive/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60"
      >
        {loading ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
        ) : (
          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
        )}
        <span>{loading ? "Cancelling..." : "Cancel Pending Request"}</span>
      </button>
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

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-3 rounded-lg border border-warning/40 bg-warning/10 p-4"
    >
      <p className="text-xs font-semibold text-warning">
        Action Needed: Please upload a clearer or corrected document (JPG, PNG, or PDF · max 5 MB)
      </p>
      <input
        type="file"
        accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
        onChange={(e) => {
          setError(null);
          setFile(e.target.files?.[0] ?? null);
        }}
        className="block w-full text-xs text-muted-foreground file:mr-3 file:rounded-md file:border-0 file:bg-primary file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-primary-foreground"
      />
      {error && <p className="text-xs text-destructive">{error}</p>}
      <button
        type="submit"
        disabled={loading || !file}
        className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-60"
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

