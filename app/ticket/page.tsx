import { redirect } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, Clock, Ticket, FilePlus2, QrCode } from "lucide-react";
import { PortalShell } from "@/components/portal/portal-shell";
import { QrTicketCard } from "@/components/ticket/qr-ticket-card";
import {
  CancelPendingButton,
  ResubmitDocumentForm,
} from "@/components/ticket/request-actions";
import { TicketRealtimeSync } from "@/components/ticket/ticket-realtime-sync";
import { getCurrentHeaderUser } from "@/lib/supabase/auth-user";
import { createClient } from "@/lib/supabase/server";
import {
  formatManilaTimestamp,
  formatServiceTypeLabel,
  isTicketPastValidUntil,
  REQUEST_STATUS_BADGE,
  TICKET_STATUS_BADGE,
} from "@/lib/utils/requests-display";
import { generateQrDataUrl } from "@/lib/utils/tickets";
import type { Database } from "@/types/database";

export const dynamic = "force-dynamic";

type TicketRow = Database["public"]["Tables"]["tickets"]["Row"];

const ACTIVE_STATUSES = ["pending", "under_review", "returned", "approved"];

function formatStatus(status: string): string {
  return status.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export default async function TicketPage({
  searchParams,
}: {
  searchParams: Promise<{ submitted?: string }>;
}): Promise<React.ReactElement> {
  const [user, params] = await Promise.all([
    getCurrentHeaderUser(),
    searchParams,
  ]);

  if (!user) {
    redirect("/?auth=login&next=/ticket");
  }

  const supabase = await createClient();
  const { data: requests } = supabase
    ? await supabase
        .from("service_requests")
        .select(
          "id, reference_no, service_type, status, staff_remarks, claim_date, mass_date, created_at"
        )
        .eq("user_id", user.id)
        .is("archived_at", null)
        .order("created_at", { ascending: false })
    : { data: [] };

  const allRequests = requests ?? [];
  const activeRequests = allRequests.filter((r) =>
    ACTIVE_STATUSES.includes(r.status)
  );
  const historyRequests = allRequests.filter(
    (r) => !ACTIVE_STATUSES.includes(r.status)
  );

  const ticketByRequestId = new Map<string, TicketRow>();
  const qrDataUrlByTicketId = new Map<string, string>();

  if (supabase && allRequests.length > 0) {
    const { data: ticketRows } = await supabase
      .from("tickets")
      .select("*")
      .in(
        "request_id",
        allRequests.map((r) => r.id)
      );

    const typedTickets = (ticketRows ?? []) as TicketRow[];
    for (const ticket of typedTickets) {
      ticketByRequestId.set(ticket.request_id, ticket);
    }

    const activeTicketQrEntries = await Promise.all(
      typedTickets
        .filter((t) => t.status === "active")
        .map(async (t) => [t.id, await generateQrDataUrl(t.ticket_code)] as const)
    );

    for (const [ticketId, dataUrl] of activeTicketQrEntries) {
      qrDataUrlByTicketId.set(ticketId, dataUrl);
    }
  }

  return (
    <PortalShell user={user} contentClassName="min-w-0 flex-1 space-y-8">
      <TicketRealtimeSync userId={user.id} />

      {params.submitted === "1" && (
        <div className="print:hidden flex items-start gap-3 rounded-xl border border-success/40 bg-success/10 p-4 text-sm">
          <CheckCircle2
            className="mt-0.5 h-5 w-5 shrink-0 text-success"
            aria-hidden="true"
          />
          <div>
            <p className="font-semibold">Request Submitted Successfully!</p>
            <p className="text-xs text-muted-foreground">
              Parish staff will review your request. You can track its live
              status below.
            </p>
          </div>
        </div>
      )}

      <section className="space-y-4">
        <div className="print:hidden flex items-center justify-between">
          <h1 className="text-2xl font-bold tracking-tight">
            My Active Requests &amp; Tickets
          </h1>
          <Link
            href="/services"
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground"
          >
            <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>New Request</span>
          </Link>
        </div>

        {activeRequests.length > 0 ? (
          <div className="space-y-4">
            {activeRequests.map((req) => {
              const ticket = ticketByRequestId.get(req.id);
              const effectiveTicketStatus = ticket
                ? ticket.status === "active" &&
                  isTicketPastValidUntil(ticket.valid_until)
                  ? "expired"
                  : ticket.status
                : null;
              const qrDataUrl = ticket
                ? qrDataUrlByTicketId.get(ticket.id)
                : undefined;

              return (
                <article
                  key={req.id}
                  className={`rounded-xl border border-border bg-card p-6 shadow-xs space-y-4 ${
                    req.status !== "approved" ? "print:hidden" : "print:border-none print:p-0 print:shadow-none"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
                    <div className="space-y-0.5">
                      <span className="font-mono text-xs font-bold text-primary">
                        {req.reference_no}
                      </span>
                      <h2 className="text-lg font-bold">
                        {formatServiceTypeLabel(req.service_type)}
                      </h2>
                    </div>
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        REQUEST_STATUS_BADGE[req.status] ??
                        "bg-muted text-foreground"
                      }`}
                    >
                      {formatStatus(req.status)}
                    </span>
                  </div>

                  {/* Status Timeline */}
                  <div className="print:hidden grid grid-cols-4 gap-2 pt-1 text-center text-xs">
                    {["pending", "under_review", "approved", "completed"].map(
                      (step, idx) => {
                        const stepOrder = [
                          "pending",
                          "under_review",
                          "approved",
                          "completed",
                        ];
                        const currentIdx =
                          req.status === "returned"
                            ? 1
                            : stepOrder.indexOf(req.status);
                        const reached = currentIdx >= idx;
                        return (
                          <div
                            key={step}
                            className={`rounded-lg border px-2 py-2 font-semibold ${
                              reached
                                ? "border-primary/40 bg-primary/10 text-primary"
                                : "border-border bg-muted/40 text-muted-foreground"
                            }`}
                          >
                            {formatStatus(step)}
                          </div>
                        );
                      }
                    )}
                  </div>

                  {req.staff_remarks && (
                    <div className="print:hidden rounded-lg border border-border bg-muted/50 p-3.5 text-xs">
                      <span className="font-semibold text-foreground">
                        Staff Remarks:{" "}
                      </span>
                      <span className="text-muted-foreground">
                        {req.staff_remarks}
                      </span>
                    </div>
                  )}

                  {req.status === "approved" &&
                  ticket &&
                  effectiveTicketStatus &&
                  qrDataUrl ? (
                    <QrTicketCard
                      ticketCode={ticket.ticket_code}
                      qrDataUrl={qrDataUrl}
                      status={effectiveTicketStatus}
                      referenceNo={req.reference_no}
                      serviceLabel={formatServiceTypeLabel(req.service_type)}
                      claimDate={req.claim_date}
                      validUntil={ticket.valid_until}
                      requesterName={user.fullName}
                    />
                  ) : (
                    req.status === "approved" && (
                      <div className="print:hidden flex items-center gap-3 rounded-lg border border-success/40 bg-success/10 p-4 text-xs">
                        <QrCode
                          className="h-5 w-5 shrink-0 text-success"
                          aria-hidden="true"
                        />
                        <div>
                          <p className="font-semibold text-foreground">
                            Approved · Claim Date: {req.claim_date}
                          </p>
                          <p className="text-muted-foreground">
                            Your QR claim ticket pass is being finalized by the
                            parish office. Please refresh shortly or contact parish
                            staff.
                          </p>
                        </div>
                      </div>
                    )
                  )}

                  {req.status === "returned" && (
                    <div className="print:hidden">
                      <ResubmitDocumentForm requestId={req.id} />
                    </div>
                  )}

                  {req.status === "pending" && (
                    <div className="print:hidden">
                      <CancelPendingButton requestId={req.id} />
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        ) : (
          <div className="print:hidden rounded-xl border border-dashed border-border bg-card p-8 text-center space-y-2">
            <Ticket
              className="mx-auto h-8 w-8 text-muted-foreground"
              aria-hidden="true"
            />
            <h2 className="text-base font-semibold">No active requests</h2>
            <p className="text-sm text-muted-foreground">
              Submit a Baptismal Certificate request or Mass Intention from the
              Services page.
            </p>
          </div>
        )}
      </section>

      {/* Request History */}
      <section className="print:hidden space-y-3">
        <h2 className="text-lg font-bold tracking-tight">Request History</h2>
        {historyRequests.length > 0 ? (
          <div className="space-y-3">
            {historyRequests.map((req) => {
              const ticket = ticketByRequestId.get(req.id);
              return (
                <div
                  key={req.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4 text-sm"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-primary">
                        {req.reference_no}
                      </span>
                      {ticket && (
                        <span
                          className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold ${TICKET_STATUS_BADGE[ticket.status]}`}
                        >
                          {ticket.ticket_code}
                        </span>
                      )}
                    </div>
                    <p className="font-semibold">
                      {formatServiceTypeLabel(req.service_type)}
                    </p>
                    <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      <span>
                        {ticket?.scanned_at
                          ? `Claimed ${formatManilaTimestamp(ticket.scanned_at)}`
                          : `Submitted ${formatManilaTimestamp(req.created_at)}`}
                      </span>
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      REQUEST_STATUS_BADGE[req.status] ??
                      "bg-muted text-foreground"
                    }`}
                  >
                    {formatStatus(req.status)}
                  </span>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground">
            No past or archived requests yet.
          </div>
        )}
      </section>
    </PortalShell>
  );
}
