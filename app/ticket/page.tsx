import { redirect } from "next/navigation";
import Link from "next/link";
import { Check, CheckCircle2, Ticket, FilePlus2, QrCode } from "lucide-react";
import { PortalShell } from "@/components/portal/portal-shell";
import { QrTicketCard } from "@/components/ticket/qr-ticket-card";
import {
  RequestHistoryList,
  type RequestHistoryItem,
} from "@/components/ticket/request-history-list";
import { CancelPendingButton } from "@/components/ticket/request-actions";
import {
  ResubmitCertificateForm,
  type ExistingCertificateDocItem,
} from "@/components/ticket/resubmit-certificate-form";
import {
  ResubmitMassIntentionForm,
  type InitialMassIntentionEntry,
} from "@/components/ticket/resubmit-mass-intention-form";
import type { CertificateServiceType } from "@/lib/actions/requests";
import type { MassScheduleOption } from "@/components/services/mass-intention-form";
import { getCurrentHeaderUser } from "@/lib/supabase/auth-user";
import { fetchServiceSettingsMap } from "@/lib/supabase/parish-data";
import { createClient } from "@/lib/supabase/server";
import { chunkArray } from "@/lib/utils/pagination";
import {
  formatIntentionTypeLabel,
  formatServiceTypeLabel,
  isCertificateServiceType,
  isTicketPastValidUntil,
  readCertificateEntries,
  readCertificateSubjectName,
  readMassIntentionEntries,
  REQUEST_STATUS_BADGE,
} from "@/lib/utils/requests-display";
import {
  addCalendarDaysIso,
  formatReadableDate,
  getManilaTodayIso,
} from "@/lib/utils/scheduling";
import { generateQrDataUrl } from "@/lib/utils/tickets";
import type { Database } from "@/types/database";

export const dynamic = "force-dynamic";

type TicketRow = Database["public"]["Tables"]["tickets"]["Row"];
type MassIntentionItemRow =
  Database["public"]["Tables"]["mass_intention_items"]["Row"];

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
          "id, reference_no, service_type, status, staff_remarks, claim_date, mass_date, mass_schedule_id, form_payload, created_at"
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

  const returnedMassIntentionIds = activeRequests
    .filter((r) => r.status === "returned" && r.service_type === "mass_intention")
    .map((r) => r.id);
  const returnedCertificateIds = activeRequests
    .filter(
      (r) => r.status === "returned" && isCertificateServiceType(r.service_type)
    )
    .map((r) => r.id);

  let schedulesForResubmit: MassScheduleOption[] = [];
  const closedDatesMap: Record<string, string> = {};
  let massLeadDays = 2;
  const todayIso = getManilaTodayIso();
  const activeItemsByRequestId = new Map<string, MassIntentionItemRow[]>();
  const existingDocsByRequestId = new Map<string, ExistingCertificateDocItem[]>();

  if (supabase && returnedMassIntentionIds.length > 0) {
    const [schedulesRes, closedRes, settingsMap, intentionItemsRes] =
      await Promise.all([
        supabase
          .from("mass_schedules")
          .select(
            "id, day_of_week, mass_time, label, language, intention_capacity"
          )
          .eq("is_active", true)
          .is("archived_at", null)
          .order("day_of_week")
          .order("mass_time"),
        supabase
          .from("closed_dates")
          .select("closed_date, reason")
          .gte("closed_date", todayIso)
          .order("closed_date"),
        fetchServiceSettingsMap(),
        supabase
          .from("mass_intention_items")
          .select("*")
          .in("request_id", returnedMassIntentionIds)
          .is("archived_at", null)
          .order("sort_index", { ascending: true }),
      ]);

    schedulesForResubmit = schedulesRes.data ?? [];
    for (const row of closedRes.data ?? []) {
      closedDatesMap[row.closed_date] = row.reason;
    }
    massLeadDays = settingsMap.get("mass_intention")?.min_lead_days ?? 2;
    for (const item of (intentionItemsRes.data ?? []) as MassIntentionItemRow[]) {
      const list = activeItemsByRequestId.get(item.request_id) ?? [];
      list.push(item);
      activeItemsByRequestId.set(item.request_id, list);
    }
  }

  if (supabase && returnedCertificateIds.length > 0) {
    const { data: docRows } = await supabase
      .from("request_documents")
      .select("id, request_id, file_name, review_status")
      .in("request_id", returnedCertificateIds)
      .order("uploaded_at", { ascending: true });

    for (const doc of docRows ?? []) {
      const list = existingDocsByRequestId.get(doc.request_id) ?? [];
      list.push({
        id: doc.id,
        fileName: doc.file_name,
        reviewStatus: doc.review_status,
      });
      existingDocsByRequestId.set(doc.request_id, list);
    }
  }

  const minMassDateIso = addCalendarDaysIso(todayIso, massLeadDays);

  const ticketByRequestId = new Map<string, TicketRow>();
  const qrDataUrlByTicketId = new Map<string, string>();

  if (supabase && allRequests.length > 0) {
    const requestChunks = chunkArray(
      allRequests.map((r) => r.id),
      80
    );
    const ticketResponses = await Promise.all(
      requestChunks.map((chunk) =>
        supabase.from("tickets").select("*").in("request_id", chunk)
      )
    );

    const typedTickets = ticketResponses.flatMap(
      (res) => (res.data ?? []) as TicketRow[]
    );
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

  const historyItems: RequestHistoryItem[] = historyRequests.map((req) => {
    const ticket = ticketByRequestId.get(req.id);
    const entries =
      req.service_type === "mass_intention"
        ? readMassIntentionEntries(req.form_payload, {
            massDate: req.mass_date,
            massScheduleId: req.mass_schedule_id,
          })
        : [];
    const summaryText = isCertificateServiceType(req.service_type)
      ? readCertificateSubjectName(req.form_payload)
      : entries.map((entry) => entry.intentionNames).filter(Boolean).join(", ");

    return {
      id: req.id,
      referenceNo: req.reference_no,
      serviceType: req.service_type,
      status: req.status,
      createdAt: req.created_at,
      claimDate: req.claim_date,
      staffRemarks: req.staff_remarks,
      ticketCode: ticket?.ticket_code ?? null,
      ticketStatus: ticket?.status ?? null,
      scannedAt: ticket?.scanned_at ?? null,
      summaryText,
      intentionCount: entries.length,
    };
  });

  return (
    <PortalShell user={user} contentClassName="min-w-0 flex-1 space-y-8">
      {params.submitted === "1" && (
        <div className="print:hidden flex items-start gap-3 rounded-lg border border-success/40 bg-success/10 p-4 text-sm">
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
        <div className="print:hidden flex flex-wrap items-center justify-between gap-3">
          <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
            My Active Requests &amp; Tickets
          </h1>
          <Link
            href="/services"
            className="pk-press inline-flex min-h-10 items-center gap-1.5 rounded-md bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <FilePlus2 className="h-4 w-4" aria-hidden="true" />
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
                  id={`request-${req.id}`}
                  className={`rounded-lg border border-border bg-card p-6 space-y-5 ${
                    req.status !== "approved"
                      ? "print:hidden"
                      : "print:border-none print:p-0 print:shadow-none"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
                    <div className="space-y-0.5">
                      <span className="font-mono text-xs font-bold text-primary">
                        {req.reference_no}
                      </span>
                      <h2 className="font-display text-xl font-bold">
                        {formatServiceTypeLabel(req.service_type)}
                      </h2>
                    </div>
                    <span
                      className={`rounded-md px-3 py-1 text-xs font-semibold ${
                        REQUEST_STATUS_BADGE[req.status] ??
                        "bg-muted text-foreground"
                      }`}
                    >
                      {formatStatus(req.status)}
                    </span>
                  </div>

                  {/* Status Timeline */}
                  <ol
                    aria-label="Request progress"
                    className="print:hidden grid grid-cols-2 gap-2 pt-1 text-xs sm:grid-cols-4"
                  >
                    {["pending", "under_review", "approved", "completed"].map(
                      (step, idx) => {
                        const stepOrder = [
                          "pending",
                          "under_review",
                          "approved",
                          "completed",
                        ];
                        const isReturned = req.status === "returned";
                        const currentIdx = isReturned
                          ? 1
                          : stepOrder.indexOf(req.status);
                        const isCurrent = currentIdx === idx;
                        const isPast = !isReturned && currentIdx > idx;
                        const reached = currentIdx >= idx;
                        const label =
                          isReturned && idx === 1
                            ? "Returned (Action Needed)"
                            : formatStatus(step);
                        return (
                          <li
                            key={step}
                            aria-current={isCurrent ? "step" : undefined}
                            className={`flex items-center gap-2 rounded-md border px-2.5 py-2 font-semibold ${
                              isReturned && idx === 1
                                ? "border-warning/60 bg-warning/15 text-warning"
                                : isCurrent
                                  ? "border-primary bg-primary/10 text-primary"
                                  : reached
                                    ? "border-primary/35 bg-primary/5 text-primary"
                                    : "border-border bg-muted/40 text-muted-foreground"
                            }`}
                          >
                            <span
                              aria-hidden="true"
                              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-xs font-bold tabular-nums ${
                                isReturned && idx === 1
                                  ? "bg-warning text-warning-foreground"
                                  : isPast
                                    ? "bg-primary text-primary-foreground"
                                    : isCurrent
                                      ? "bg-primary text-primary-foreground"
                                      : "bg-muted text-muted-foreground"
                              }`}
                            >
                              {isPast ? (
                                <Check className="h-3 w-3" />
                              ) : (
                                idx + 1
                              )}
                            </span>
                            <span className="truncate">{label}</span>
                          </li>
                        );
                      }
                    )}
                  </ol>

                  {isCertificateServiceType(req.service_type) && (() => {
                    const certEntries = readCertificateEntries(
                      req.service_type,
                      req.form_payload
                    );
                    if (certEntries.length === 0) return null;
                    return (
                      <div className="print:hidden space-y-2 rounded-lg border border-border bg-muted/35 p-3.5 text-xs">
                        <p className="font-semibold text-foreground">
                          {certEntries.length > 1
                            ? `Requested Certificates (${certEntries.length})`
                            : "Requested Certificate"}
                        </p>
                        <ul className="space-y-1.5">
                          {certEntries.map((entry, idx) => (
                            <li
                              key={`${req.id}-cert-${idx}`}
                              className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 border-t border-border/60 pt-1.5 first:border-t-0 first:pt-0"
                            >
                              <span className="font-medium text-foreground">
                                {certEntries.length > 1 ? `#${idx + 1} · ` : ""}
                                {entry.subjectName}
                              </span>
                              <span className="text-xs text-muted-foreground">
                                Purpose: {entry.purpose}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    );
                  })()}

                  {req.service_type === "mass_intention" && (() => {
                    const entries = readMassIntentionEntries(req.form_payload, {
                      massDate: req.mass_date,
                    });
                    if (entries.length === 0) return null;
                    return (
                      <div className="print:hidden space-y-2 rounded-lg border border-border bg-muted/35 p-3.5 text-xs">
                        <p className="font-semibold text-foreground">
                          {entries.length > 1
                            ? `Scheduled Mass Intentions (${entries.length})`
                            : "Scheduled Mass Intention"}
                        </p>
                        <ul className="space-y-1.5">
                          {entries.map((entry, idx) => (
                            <li
                              key={`${req.id}-mi-${idx}`}
                              className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 border-t border-border/60 pt-1.5 first:border-t-0 first:pt-0"
                            >
                              <span className="font-medium text-foreground">
                                {entries.length > 1 ? `#${idx + 1} · ` : ""}
                                {formatIntentionTypeLabel(entry.intentionType)}:{" "}
                                <span className="font-normal text-muted-foreground">
                                  {entry.intentionNames}
                                </span>
                              </span>
                              <span className="shrink-0 text-xs font-medium text-primary">
                                {entry.massDate
                                  ? formatReadableDate(entry.massDate)
                                  : "TBD"}
                                {entry.massScheduleLabel
                                  ? ` · ${entry.massScheduleLabel}`
                                  : ""}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    );
                  })()}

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
                      {req.service_type === "mass_intention" ? (
                        <ResubmitMassIntentionForm
                          requestId={req.id}
                          initialEntries={(() => {
                            const dbRows = activeItemsByRequestId.get(req.id);
                            if (dbRows && dbRows.length > 0) {
                              return dbRows.map(
                                (item): InitialMassIntentionEntry => ({
                                  intentionType: item.intention_type,
                                  intentionNames: item.intention_names,
                                  massDate: item.mass_date,
                                  massScheduleId: item.mass_schedule_id,
                                  additionalNotes: item.additional_notes,
                                })
                              );
                            }
                            return readMassIntentionEntries(req.form_payload, {
                              massDate: req.mass_date,
                              massScheduleId: req.mass_schedule_id,
                            }).map(
                              (entry): InitialMassIntentionEntry => ({
                                intentionType: entry.intentionType,
                                intentionNames: entry.intentionNames,
                                massDate: entry.massDate,
                                massScheduleId: entry.massScheduleId,
                                additionalNotes: entry.additionalNotes,
                              })
                            );
                          })()}
                          schedules={schedulesForResubmit}
                          minDateIso={minMassDateIso}
                          leadDays={massLeadDays}
                          closedDatesMap={closedDatesMap}
                        />
                      ) : (
                        <ResubmitCertificateForm
                          requestId={req.id}
                          serviceType={req.service_type as CertificateServiceType}
                          initialPayload={req.form_payload}
                          todayIso={todayIso}
                          existingDocuments={
                            existingDocsByRequestId.get(req.id) ?? []
                          }
                        />
                      )}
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
          <div className="print:hidden rounded-lg border border-dashed border-border bg-card p-8 text-center space-y-2">
            <Ticket
              className="mx-auto h-8 w-8 text-muted-foreground"
              aria-hidden="true"
            />
            <h2 className="text-base font-semibold">No active requests</h2>
            <p className="text-sm text-muted-foreground">
              Submit a Parish Certificate request or Mass Intention from the
              Services page.
            </p>
          </div>
        )}
      </section>

      {/* Request History */}
      <section className="print:hidden space-y-3">
        <h2 className="text-lg font-bold tracking-tight">Request History</h2>
        <RequestHistoryList items={historyItems} />
      </section>
    </PortalShell>
  );
}
