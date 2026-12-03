import * as React from "react";
import { ScanQrCode } from "lucide-react";
import { PortalShell } from "@/components/portal/portal-shell";
import {
  ClaimedTicketsHistory,
  type ClaimedTicketHistoryItem,
} from "@/components/staff/claimed-tickets-history";
import { QrScannerPanel } from "@/components/staff/qr-scanner-panel";
import {
  fetchProfileMap,
  requireStaffPageUser,
} from "@/lib/supabase/staff-queries";
import { createClient } from "@/lib/supabase/server";
import { chunkArray, getManilaMonthKey } from "@/lib/utils/pagination";
import type { ServiceType } from "@/types/database";

export const dynamic = "force-dynamic";

const SCANNER_HISTORY_LIMIT = 500;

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
  user_id: string | null;
  submission_channel: string | null;
  walk_in_full_name: string | null;
}

export default async function StaffScannerPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string }>;
}): Promise<React.ReactElement> {
  const [user, resolvedSearchParams] = await Promise.all([
    requireStaffPageUser("/staff/scanner"),
    searchParams,
  ]);
  const initialCode = resolvedSearchParams.code?.trim() || "";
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
      .limit(SCANNER_HISTORY_LIMIT);

    recentScans = (usedTickets ?? []) as RecentScannedTicket[];

    if (recentScans.length > 0) {
      const requestIdChunks = chunkArray(
        recentScans.map((t) => t.request_id),
        80
      );
      const reqResponses = await Promise.all(
        requestIdChunks.map((chunk) =>
          supabase
            .from("service_requests")
            .select(
              "id, reference_no, service_type, user_id, submission_channel, walk_in_full_name"
            )
            .in("id", chunk)
        )
      );

      const typedReqs = reqResponses.flatMap(
        (res) => (res.data ?? []) as LinkedRequestInfo[]
      );
      for (const req of typedReqs) {
        requestMap.set(req.id, req);
      }

      profileMap = await fetchProfileMap(
        supabase,
        typedReqs.map((req) => req.user_id)
      );
    }
  }

  const claimedItems: ClaimedTicketHistoryItem[] = recentScans.map((ticket) => {
    const req = requestMap.get(ticket.request_id);
    const requester = req?.user_id ? profileMap.get(req.user_id) : undefined;
    const claimantName =
      req?.submission_channel === "walk_in"
        ? req.walk_in_full_name || "Walk-In Guest"
        : (requester?.full_name ?? "Parishioner");
    return {
      id: ticket.id,
      ticketCode: ticket.ticket_code,
      requestId: req?.id ?? null,
      referenceNo: req?.reference_no ?? null,
      serviceType: req?.service_type ?? null,
      claimantName,
      scannedAt: ticket.scanned_at,
      monthKey: getManilaMonthKey(ticket.scanned_at),
      amountReceived: ticket.amount_received,
    };
  });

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

      <QrScannerPanel initialCode={initialCode} />

      {/* Recently Claimed Tickets */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-base font-bold text-foreground">
            Recently Claimed Tickets
          </h2>
          {claimedItems.length >= SCANNER_HISTORY_LIMIT && (
            <span className="text-xs text-muted-foreground">
              Showing latest {SCANNER_HISTORY_LIMIT} claimed tickets
            </span>
          )}
        </div>
        <ClaimedTicketsHistory items={claimedItems} />
      </section>
    </PortalShell>
  );
}
