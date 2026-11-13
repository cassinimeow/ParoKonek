"use client";

import * as React from "react";
import Image from "next/image";
import {
  CalendarDays,
  Check,
  Clock,
  Copy,
  Printer,
  QrCode,
  ShieldCheck,
} from "lucide-react";
import { PARISH_INFO } from "@/lib/constants/parish";
import {
  formatManilaTimestamp,
  formatRequestStatus,
  TICKET_STATUS_BADGE,
} from "@/lib/utils/requests-display";
import { formatReadableDate } from "@/lib/utils/scheduling";
import type { TicketStatus } from "@/types/database";

interface QrTicketCardProps {
  ticketCode: string;
  qrDataUrl: string;
  status: TicketStatus;
  referenceNo: string;
  serviceLabel: string;
  claimDate: string | null;
  validUntil: string;
  requesterName: string;
}

export function QrTicketCard({
  ticketCode,
  qrDataUrl,
  status,
  referenceNo,
  serviceLabel,
  claimDate,
  validUntil,
  requesterName,
}: QrTicketCardProps): React.ReactElement {
  const [copied, setCopied] = React.useState(false);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(ticketCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard may be unavailable in insecure contexts
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div
      className={`rounded-xl border p-5 space-y-4 print:border-border print:bg-card print:break-inside-avoid ${
        status === "expired"
          ? "border-destructive/40 bg-destructive/5"
          : "border-success/40 bg-success/5"
      }`}
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 pb-3">
        <div className="flex items-center gap-2">
          <QrCode className="h-5 w-5 text-primary" aria-hidden="true" />
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-primary">
              {PARISH_INFO.systemName} Official Claim Pass
            </p>
            <p className="text-[11px] text-muted-foreground">
              {PARISH_INFO.name}
            </p>
          </div>
        </div>

        <span
          className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${TICKET_STATUS_BADGE[status]}`}
        >
          Ticket: {formatRequestStatus(status)}
        </span>
      </div>

      {/* Main Split: QR Image + Claim Details */}
      <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-start">
        {/* Crisp white quiet zone ensures QR camera readability even in Dark Mode */}
        <div className="flex flex-col items-center gap-2 shrink-0">
          <div className="inline-flex rounded-xl border border-border bg-white p-3 shadow-xs">
            <Image
              src={qrDataUrl}
              alt={`QR Claim Ticket ${ticketCode}`}
              width={200}
              height={200}
              unoptimized
              className="h-44 w-44 sm:h-48 sm:w-48"
            />
          </div>
          <p className="font-mono text-xs font-bold tracking-wider text-foreground">
            {ticketCode}
          </p>
        </div>

        <div className="w-full min-w-0 flex-1 space-y-3 text-xs">
          <div className="grid gap-2.5 sm:grid-cols-2">
            <div>
              <p className="text-muted-foreground">Claimant Name</p>
              <p className="font-semibold text-foreground">{requesterName}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Service &amp; Reference</p>
              <p className="font-semibold text-foreground">
                {serviceLabel}{" "}
                <span className="font-mono text-primary">({referenceNo})</span>
              </p>
            </div>
            <div>
              <p className="inline-flex items-center gap-1 text-muted-foreground">
                <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                Scheduled Claim Date
              </p>
              <p className="font-bold text-foreground">
                {claimDate ? formatReadableDate(claimDate) : "TBD"}
              </p>
            </div>
            <div>
              <p className="inline-flex items-center gap-1 text-muted-foreground">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                Valid Until
              </p>
              <p className="font-medium text-foreground">
                {formatManilaTimestamp(validUntil)}
              </p>
            </div>
          </div>

          <div className="rounded-lg border border-border bg-card p-3 space-y-1.5 text-muted-foreground">
            {status === "expired" ? (
              <p className="font-semibold text-destructive">
                This QR claim pass expired after its 7-working-day claiming
                window. Please contact the parish office or submit a new
                request.
              </p>
            ) : (
              <>
                <p className="font-semibold text-foreground">
                  Parish Office Claiming Reminders:
                </p>
                <ul className="list-disc space-y-1 pl-4">
                  <li>
                    Present this QR code (or printed ticket code) and a{" "}
                    <strong className="text-foreground">
                      valid physical government ID
                    </strong>{" "}
                    at the parish office counter.
                  </li>
                  <li>
                    Settle any applicable fees or voluntary donations directly at
                    the counter upon release.
                  </li>
                </ul>
              </>
            )}
          </div>

          <p className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <ShieldCheck className="h-3.5 w-3.5 text-success" aria-hidden="true" />
            <span>
              RA 10173 Privacy Protected: QR code encodes only your random ticket
              code.
            </span>
          </p>

          <div className="flex flex-wrap gap-2 pt-1 print:hidden">
            <button
              type="button"
              onClick={() => void handleCopyCode()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-semibold text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-success" aria-hidden="true" />
                  <span>Copied Code</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copy Ticket Code</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-primary-foreground shadow-xs transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Print Ticket Pass</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
