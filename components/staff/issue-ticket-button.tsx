"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Loader2, QrCode, AlertCircle } from "lucide-react";
import { ensureTicketForApprovedRequestAction } from "@/lib/actions/staff";

export function IssueTicketButton({
  requestId,
}: {
  requestId: string;
}): React.ReactElement {
  const router = useRouter();
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const handleIssue = async () => {
    setError(null);
    setLoading(true);
    const res = await ensureTicketForApprovedRequestAction(requestId);
    setLoading(false);

    if (!res.success) {
      setError(res.message);
      return;
    }

    router.refresh();
  };

  return (
    <div className="space-y-2 pt-2">
      {error && (
        <p className="flex items-center gap-1.5 text-xs text-destructive">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}
      <button
        type="button"
        disabled={loading}
        onClick={handleIssue}
        className="inline-flex h-9 items-center gap-2 rounded-lg bg-primary px-3.5 text-xs font-semibold text-primary-foreground shadow-xs transition-colors hover:bg-primary/90 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {loading ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
        ) : (
          <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
        )}
        <span>{loading ? "Generating Ticket..." : "Issue QR Ticket Now"}</span>
      </button>
    </div>
  );
}
