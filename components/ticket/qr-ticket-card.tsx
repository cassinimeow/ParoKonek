"use client";

import * as React from "react";
import Image from "next/image";
import {
  CalendarDays,
  Check,
  Clock,
  Copy,
  Download,
  Printer,
  QrCode,
  ShieldCheck,
} from "lucide-react";
import { PARISH_INFO } from "@/lib/constants/parish";
import {
  formatManilaTimestamp,
  formatRequestStatus,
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
  const [downloaded, setDownloaded] = React.useState(false);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(ticketCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard may be unavailable in insecure contexts
    }
  };

  const handleDownloadQr = () => {
    const link = document.createElement("a");
    link.href = qrDataUrl;
    link.download = `ParoKonek-QR-${ticketCode}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setDownloaded(true);
    window.setTimeout(() => setDownloaded(false), 2000);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div
      className={`printable-ticket-pass overflow-hidden rounded-lg border bg-card ${
        status === "expired" ? "border-destructive/50" : "border-border"
      }`}
    >
      {/* Official Pass Masthead */}
      <div className="pk-ticket-sheen flex flex-wrap items-center justify-between gap-2 border-b-2 border-gold bg-brand px-5 py-3.5 text-brand-foreground">
        <div className="flex items-center gap-2.5">
          <QrCode className="h-5 w-5 shrink-0 text-gold" aria-hidden="true" />
          <div>
            <p className="text-xs font-bold uppercase tracking-wider">
              {PARISH_INFO.systemName} Official Claim Pass
            </p>
            <p className="text-xs opacity-90">{PARISH_INFO.name}</p>
          </div>
        </div>

        <span
          className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
            status === "active"
              ? "bg-gold text-gold-foreground"
              : status === "expired"
                ? "bg-card text-destructive"
                : "bg-card text-foreground"
          }`}
        >
          Ticket: {formatRequestStatus(status)}
        </span>
      </div>

      {/* Perforated Ticket Stub Layout */}
      <div className="flex flex-col gap-6 p-5 sm:flex-row sm:items-start">
        {/* Stub Left: Crisp White QR Quiet Zone + Ticket Code */}
        <div className="flex shrink-0 flex-col items-center gap-2.5 border-b border-dashed border-border pb-5 sm:border-b-0 sm:border-r sm:pb-0 sm:pr-6">
          <div className="inline-flex rounded-md border border-border bg-white p-3">
            <Image
              src={qrDataUrl}
              alt={`QR Claim Ticket ${ticketCode}`}
              width={200}
              height={200}
              unoptimized
              className="h-44 w-44 sm:h-48 sm:w-48"
            />
          </div>
          <p className="rounded-md bg-muted px-3 py-1 font-mono text-sm font-bold tracking-wider text-foreground tabular-nums">
            {ticketCode}
          </p>
        </div>

        {/* Stub Right: Structured Claim Ledger + Reminders */}
        <div className="min-w-0 flex-1 space-y-4 text-sm">
          <dl className="grid gap-3 sm:grid-cols-2">
            <div>
              <dt className="text-xs text-muted-foreground">Claimant Name</dt>
              <dd className="font-semibold text-foreground">{requesterName}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">
                Service &amp; Reference
              </dt>
              <dd className="font-semibold text-foreground">
                {serviceLabel}{" "}
                <span className="font-mono text-xs text-primary">
                  ({referenceNo})
                </span>
              </dd>
            </div>
            <div>
              <dt className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Scheduled Claim Date</span>
              </dt>
              <dd className="font-bold text-foreground">
                {claimDate ? formatReadableDate(claimDate) : "TBD"}
              </dd>
            </div>
            <div>
              <dt className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Valid Until</span>
              </dt>
              <dd className="font-medium text-foreground">
                {formatManilaTimestamp(validUntil)}
              </dd>
            </div>
          </dl>

          <div className="space-y-1.5 rounded-md bg-muted/50 p-3.5 text-xs text-muted-foreground">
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
                    Check in at the Parish Walk-In Kiosk upon arrival to receive
                    your counter claim queue number (<span className="font-mono">C-</span>).
                  </li>
                  <li>
                    Settle any applicable fees or voluntary donations directly at
                    the counter upon release.
                  </li>
                </ul>
              </>
            )}
          </div>

          <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <ShieldCheck className="h-3.5 w-3.5 text-success" aria-hidden="true" />
            <span>
              RA 10173 Privacy Protected: QR code encodes only your random ticket
              code.
            </span>
          </p>

          <div className="flex flex-wrap gap-2.5 pt-1 print:hidden">
            <button
              type="button"
              onClick={() => void handleCopyCode()}
              className="pk-press inline-flex min-h-10 items-center gap-1.5 rounded-md border border-border bg-background px-3.5 py-2 text-xs font-semibold text-foreground hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {copied ? (
                <span className="pk-badge-pop inline-flex items-center gap-1.5">
                  <Check className="h-3.5 w-3.5 text-success" aria-hidden="true" />
                  <span>Copied Code</span>
                </span>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copy Ticket Code</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleDownloadQr}
              className="pk-press inline-flex min-h-10 items-center gap-1.5 rounded-md border border-border bg-background px-3.5 py-2 text-xs font-semibold text-foreground hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              {downloaded ? (
                <span className="pk-badge-pop inline-flex items-center gap-1.5">
                  <Check className="h-3.5 w-3.5 text-success" aria-hidden="true" />
                  <span>Saved PNG</span>
                </span>
              ) : (
                <>
                  <Download className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  <span>Download QR</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="pk-press inline-flex min-h-10 items-center gap-1.5 rounded-md bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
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
