import * as React from "react";
import Link from "next/link";
import { ArrowLeft, ShieldAlert } from "lucide-react";

interface AdminRequiredNoticeProps {
  areaName: string;
  description: string;
}

export function AdminRequiredNotice({
  areaName,
  description,
}: AdminRequiredNoticeProps): React.ReactElement {
  return (
    <div className="flex flex-col items-start gap-4 rounded-2xl border border-warning/30 bg-card p-6 shadow-xs sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-warning/15 text-warning">
          <ShieldAlert className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="space-y-1">
          <h1 className="text-lg font-bold text-foreground">
            Administrator Access Required — {areaName}
          </h1>
          <p className="max-w-xl text-sm text-muted-foreground">
            {description}
          </p>
        </div>
      </div>
      <Link
        href="/staff"
        className="inline-flex h-10 shrink-0 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-xs transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to Staff Dashboard
      </Link>
    </div>
  );
}
