import * as React from "react";
import Link from "next/link";
import { CheckCircle2, ScanQrCode } from "lucide-react";
import { PortalShell } from "@/components/portal/portal-shell";
import { QrScannerPanel } from "@/components/staff/qr-scanner-panel";
import {
  fetchProfileMap,
  requireStaffPageUser,
} from "@/lib/supabase/staff-queries";
import { createClient } from "@/lib/supabase/server";
import {
  formatManilaTimestamp,
  formatServiceTypeLabel,
} from "@/lib/utils/requests-display";
import type { ServiceType } from "@/types/database";

export const dynamic = "force-dynamic";

interface RecentScannedTicket {
  id: string;
  ticket_code: string;
  request_id: string;
  scanned_at: string | null;
  amount_received: number | null;
}

interface LinkedRequestInfo {
  id: string;
  reference_no: string;
  service_type: ServiceType;
  user_id: string;
}

export default async function StaffScannerPage(): Promise<React.ReactElement> {
  const user = await requireStaffPageUser("/staff/scanner");
  const supabase = await createClient();

  let recentScans: RecentScannedTicket[] = [];
  const requestMap = new Map<string, LinkedRequestInfo>();
  let profileMap = new Map<string, { full_name: string }>();

  if (supabase) {
    const { data: usedTickets } = await supabase
      .from("tickets")
      .select("id, ticket_code, request_id, scanned_at, amount_received")
      .eq("status", "used")
      .order("scanned_at", { ascending: false })
      .limit(8);

    recentScans = (usedTickets ?? []) as RecentScannedTicket[];

    if (recentScans.length > 0) {
      const { data: reqRows } = await supabase
        .from("service_requests")
        .select("id, reference_no, service_type, user_id")
        .in(
          "id",
          recentScans.map((t) => t.request_id)
        );

      const typedReqs = (reqRows ?? []) as LinkedRequestInfo[];
      for (const req of typedReqs) {
        requestMap.set(req.id, req);
      }

      profileMap = await fetchProfileMap(
        supabase,
        typedReqs.map((req) => req.user_id)
      );
    }
  }

  return (
    <PortalShell user={user} contentClassName="min-w-0 w-full flex-1 space-y-8">
      <header className="space-y-1">
        <p className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wider text-primary uppercase">
          <ScanQrCode className="h-3.5 w-3.5" aria-hidden="true" />
          On-Site Claim Verification
        </p>
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          QR Code Ticket Scanner
        </h1>
        <p className="text-sm text-muted-foreground">
          Scan the parishioner&apos;s QR code or enter their ticket code, inspect
          their physical ID, and mark the single-use ticket as completed.
        </p>
      </header>

      <QrScannerPanel />

      {/* Recently Claimed Tickets */}
      <section className="space-y-3">
        <h2 className="text-base font-bold text-foreground">
          Recently Claimed Tickets
        </h2>
        {recentScans.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-card p-8 text-center text-xs text-muted-foreground">
            No tickets have been claimed yet. Scanned claims will appear here.
          </div>
        ) : (
          <div className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card shadow-xs">
            {recentScans.map((ticket) => {
              const req = requestMap.get(ticket.request_id);
              const requester = req
                ? profileMap.get(req.user_id)
                : undefined;

              return (
                <div
                  key={ticket.id}
                  className="flex flex-col justify-between gap-2 p-4 text-xs sm:flex-row sm:items-center"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <CheckCircle2
                        className="h-3.5 w-3.5 text-success"
                        aria-hidden="true"
                      />
                      <span className="font-mono font-bold text-primary">
                        {ticket.ticket_code}
                      </span>
                      {req && (
                        <Link
                          href={`/staff/requests/${req.id}`}
                          className="font-mono text-muted-foreground hover:text-primary hover:underline"
                        >
                          {req.reference_no}
                        </Link>
                      )}
                      {req && (
                        <span className="rounded-md bg-muted px-2 py-0.5 text-[11px] font-medium text-foreground">
                          {formatServiceTypeLabel(req.service_type)}
                        </span>
                      )}
                    </div>
                    <p className="text-muted-foreground">
                      Claimed by{" "}
                      <span className="font-medium text-foreground">
                        {requester?.full_name ?? "Parishioner"}
                      </span>{" "}
                      on {formatManilaTimestamp(ticket.scanned_at)}
                    </p>
                  </div>

                  {typeof ticket.amount_received === "number" && (
                    <span className="self-start shrink-0 rounded-md bg-success/15 px-2.5 py-1 font-semibold text-success sm:self-center">
                      PHP {ticket.amount_received.toFixed(2)}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </PortalShell>
  );
}
