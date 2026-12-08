import * as React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileText,
  History,
  Mail,
  Phone,
  QrCode,
  ScanQrCode,
  ShieldCheck,
  User,
} from "lucide-react";
import { PortalShell } from "@/components/portal/portal-shell";
import {
  DocumentReviewCard,
  type StaffDocumentItem,
} from "@/components/staff/document-review-card";
import { IssueTicketButton } from "@/components/staff/issue-ticket-button";
import { ReviewDecisionForm } from "@/components/staff/review-decision-form";
import { WalkInCounterControls } from "@/components/staff/walk-in-counter-controls";
import {
  fetchMassScheduleMap,
  fetchProfileMap,
  fetchSchedulingContext,
  requireStaffPageUser,
} from "@/lib/supabase/staff-queries";
import { createClient } from "@/lib/supabase/server";
import { isAdminRole } from "@/lib/utils/roles";
import {
  extractDocumentSlotKey,
  format24hTimeTo12h,
  formatIntentionTypeLabel,
  formatManilaTimestamp,
  formatQueueStatus,
  formatRequestStatus,
  formatServiceTypeLabel,
  getDocumentApprovalBlockReason,
  isCertificateServiceType,
  QUEUE_STATUS_BADGE,
  readCertificateEntries,
  readMassIntentionEntries,
  REQUEST_STATUS_BADGE,
  resolveRequesterInfo,
  TICKET_STATUS_BADGE,
  type PayloadMassIntentionEntry,
} from "@/lib/utils/requests-display";
import {
  checkDateAvailability,
  computeEarliestClaimDateIso,
  formatReadableDate,
  getManilaTodayIso,
  getUpcomingValidClaimDates,
} from "@/lib/utils/scheduling";
import type { Database } from "@/types/database";

export const dynamic = "force-dynamic";

type ServiceRequestRow = Database["public"]["Tables"]["service_requests"]["Row"];
type RequestDocumentRow = Database["public"]["Tables"]["request_documents"]["Row"];
type MassIntentionItemRow =
  Database["public"]["Tables"]["mass_intention_items"]["Row"];
type AuditLogRow = Database["public"]["Tables"]["audit_logs"]["Row"];
type TicketRow = Database["public"]["Tables"]["tickets"]["Row"];

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface StaffRequestDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function StaffRequestDetailPage({
  params,
}: StaffRequestDetailPageProps): Promise<React.ReactElement> {
  const { id } = await params;

  if (!UUID_REGEX.test(id)) {
    notFound();
  }

  const supabase = await createClient();
  const todayIso = getManilaTodayIso();

  if (!supabase) {
    const user = await requireStaffPageUser(`/staff/requests/${id}`);
    return (
      <PortalShell user={user} contentClassName="min-w-0 w-full flex-1 space-y-6">
        <div className="rounded-2xl border border-destructive/30 bg-destructive/10 p-6 text-sm text-destructive">
          <p className="font-semibold">Unable to connect to parish database</p>
          <p className="mt-1">
            Supabase client configuration is unavailable. Please verify your environment settings.
          </p>
        </div>
      </PortalShell>
    );
  }

  // Parallelize auth check alongside request/sub-resource queries and Stage 2 lookups
  // so Supabase RTTs overlap instead of waterfalling sequentially.
  const [user, detailPayload] = await Promise.all([
    requireStaffPageUser(`/staff/requests/${id}`),
    (async () => {
      const [
        requestRes,
        docsRes,
        intentionItemsRes,
        schedulingCtx,
        ticketRes,
        auditRes,
      ] = await Promise.all([
        supabase
          .from("service_requests")
          .select("*")
          .eq("id", id)
          .maybeSingle(),
        supabase
          .from("request_documents")
          .select(
            "id, request_id, label, storage_path, file_name, mime_type, size_bytes, review_status, remarks, uploaded_at"
          )
          .eq("request_id", id)
          .order("uploaded_at", { ascending: true }),
        supabase
          .from("mass_intention_items")
          .select("*")
          .eq("request_id", id)
          .is("archived_at", null)
          .order("sort_index", { ascending: true }),
        fetchSchedulingContext(supabase, todayIso),
        supabase
          .from("tickets")
          .select("*")
          .eq("request_id", id)
          .maybeSingle(),
        supabase
          .from("audit_logs")
          .select("*")
          .eq("entity_id", id)
          .order("created_at", { ascending: false })
          .limit(30),
      ]);

      if (requestRes.error || !requestRes.data) {
        return {
          error: requestRes.error?.message ?? null,
          request: null as ServiceRequestRow | null,
          rawDocs: [] as RequestDocumentRow[],
          intentionItems: [] as MassIntentionItemRow[],
          schedulingCtx,
          scheduleMap: new Map(),
          ticketRow: null as TicketRow | null,
          auditLogs: [] as AuditLogRow[],
          profileMap: new Map(),
          signedUrlByPath: new Map<string, string | null>(),
        };
      }

      const requestRow = requestRes.data as ServiceRequestRow;
      const rawDocs = (docsRes.data ?? []) as RequestDocumentRow[];
      const intentionItems = (intentionItemsRes.data ??
        []) as MassIntentionItemRow[];
      const ticketRow = (ticketRes.data ?? null) as TicketRow | null;
      const auditLogs = (auditRes.data ?? []) as AuditLogRow[];

      const profileIdsToLoad = [
        requestRow.user_id,
        requestRow.reviewed_by,
        ticketRow?.scanned_by ?? null,
        ...auditLogs.map((log) => log.actor_id),
      ].filter((val): val is string => Boolean(val));

      const payloadEntries =
        requestRow.service_type === "mass_intention"
          ? readMassIntentionEntries(requestRow.form_payload, {
              massDate: requestRow.mass_date,
              massScheduleId: requestRow.mass_schedule_id,
            })
          : [];

      const scheduleIdsToLoad = Array.from(
        new Set(
          [
            requestRow.mass_schedule_id,
            ...intentionItems.map((i) => i.mass_schedule_id),
            ...payloadEntries.map((i) => i.massScheduleId),
          ].filter((val): val is string => Boolean(val))
        )
      );

      const storagePaths = rawDocs.map((doc) => doc.storage_path);

      const [profileMap, scheduleMap, signedUrlsRes] = await Promise.all([
        fetchProfileMap(supabase, profileIdsToLoad),
        fetchMassScheduleMap(supabase, scheduleIdsToLoad),
        storagePaths.length > 0
          ? supabase.storage
              .from("request-documents")
              .createSignedUrls(storagePaths, 300)
          : Promise.resolve({ data: [], error: null }),
      ]);

      const signedUrlByPath = new Map<string, string | null>();
      for (const entry of signedUrlsRes.data ?? []) {
        if (entry.path) {
          signedUrlByPath.set(entry.path, entry.signedUrl ?? null);
        }
      }

      return {
        error: null as string | null,
        request: requestRow,
        rawDocs,
        intentionItems,
        schedulingCtx,
        scheduleMap,
        ticketRow,
        auditLogs,
        profileMap,
        signedUrlByPath,
      };
    })(),
  ]);

  if (detailPayload.error) {
    return (
      <PortalShell user={user} contentClassName="min-w-0 w-full flex-1 space-y-6">
        <div className="flex items-start gap-3 rounded-2xl border border-destructive/30 bg-destructive/10 p-6 text-sm text-destructive">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">Could not load service request</p>
            <p className="mt-1">{detailPayload.error}</p>
          </div>
        </div>
      </PortalShell>
    );
  }

  if (!detailPayload.request) {
    notFound();
  }

  const request = detailPayload.request;
  const rawDocs = detailPayload.rawDocs;
  const intentionItems = detailPayload.intentionItems;
  const schedulingCtx = detailPayload.schedulingCtx;
  const scheduleMap = detailPayload.scheduleMap;
  const ticketRow = detailPayload.ticketRow;
  const auditLogs = isAdminRole(user.role) ? detailPayload.auditLogs : [];
  const profileMap = detailPayload.profileMap;

  const resolvedIntentionEntries: PayloadMassIntentionEntry[] =
    request.service_type === "mass_intention"
      ? intentionItems.length > 0
        ? intentionItems.map((item) => ({
            intentionType: item.intention_type,
            intentionNames: item.intention_names,
            massDate: item.mass_date,
            massScheduleId: item.mass_schedule_id,
            additionalNotes: item.additional_notes,
          }))
        : readMassIntentionEntries(request.form_payload, {
            massDate: request.mass_date,
            massScheduleId: request.mass_schedule_id,
          })
      : [];

  const certificateEntries = isCertificateServiceType(request.service_type)
    ? readCertificateEntries(request.service_type, request.form_payload)
    : [];

  const documentItems: StaffDocumentItem[] = rawDocs.map((doc) => ({
    id: doc.id,
    requestId: doc.request_id,
    label: doc.label,
    fileName: doc.file_name,
    mimeType: doc.mime_type,
    sizeBytes: doc.size_bytes,
    reviewStatus: doc.review_status,
    remarks: doc.remarks,
    uploadedAt: doc.uploaded_at,
    signedUrl: detailPayload.signedUrlByPath.get(doc.storage_path) ?? null,
  }));

  const requesterInfo = resolveRequesterInfo(request, profileMap);
  const isWalkIn = requesterInfo.isWalkIn;
  const reviewer = request.reviewed_by
    ? profileMap.get(request.reviewed_by)
    : undefined;
  const ticketScanner = ticketRow?.scanned_by
    ? profileMap.get(ticketRow.scanned_by)
    : undefined;

  const serviceSetting = schedulingCtx.settingsByType.get(request.service_type);
  const processingWorkingDays =
    serviceSetting?.processing_working_days ??
    (isCertificateServiceType(request.service_type) ? 3 : 0);

  const earliestClaimDateIso = computeEarliestClaimDateIso(
    todayIso,
    processingWorkingDays,
    schedulingCtx.officeHours,
    schedulingCtx.closedDates
  );

  let defaultClaimDateIso = earliestClaimDateIso;
  if (
    request.service_type === "mass_intention" &&
    request.mass_date &&
    request.mass_date >= earliestClaimDateIso &&
    checkDateAvailability(
      request.mass_date,
      schedulingCtx.officeHours,
      schedulingCtx.closedDates
    ).valid
  ) {
    defaultClaimDateIso = request.mass_date;
  }

  const upcomingValidDates = getUpcomingValidClaimDates({
    startDateIso: earliestClaimDateIso,
    officeHours: schedulingCtx.officeHours,
    closedDates: schedulingCtx.closedDates,
    count: 6,
  });

  const isArchived = request.archived_at !== null;
  const canReview =
    !isArchived &&
    (request.status === "pending" || request.status === "under_review");
  const approvalBlockedReason = getDocumentApprovalBlockReason(rawDocs);

  const docSummaryCounts = {
    total: documentItems.length,
    accepted: documentItems.filter((d) => d.reviewStatus === "accepted").length,
    rejected: documentItems.filter((d) => d.reviewStatus === "rejected").length,
    pending: documentItems.filter((d) => d.reviewStatus === "pending").length,
  };

  return (
    <PortalShell user={user} contentClassName="min-w-0 w-full flex-1 space-y-6">
      {/* Breadcrumb Back Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/staff/requests"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Review Queue
        </Link>

        <span className="text-xs text-muted-foreground">
          Last updated {formatManilaTimestamp(request.updated_at)}
        </span>
      </div>

      {/* Request Summary Header */}
      <section className="rounded-2xl border border-border bg-card p-6 shadow-xs">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="font-mono text-lg font-bold text-primary">
                {request.reference_no}
              </span>
              <span
                className={`inline-flex items-center rounded-full px-3 py-0.5 text-xs font-semibold ${REQUEST_STATUS_BADGE[request.status]}`}
              >
                {formatRequestStatus(request.status)}
              </span>
              <span className="rounded-md bg-muted px-2.5 py-0.5 text-xs font-medium text-foreground">
                {formatServiceTypeLabel(request.service_type)}
              </span>
              {isWalkIn && request.queue_number && (
                <span className="inline-flex items-center rounded-md bg-secondary px-2.5 py-0.5 font-mono text-xs font-bold text-secondary-foreground">
                  Walk-In · Queue {request.queue_number} · Counter ID Check
                </span>
              )}
              {isWalkIn && request.queue_status && (
                <span
                  className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${QUEUE_STATUS_BADGE[request.queue_status]}`}
                >
                  {formatQueueStatus(request.queue_status)}
                </span>
              )}
              {isArchived && (
                <span className="rounded-md bg-destructive/15 px-2.5 py-0.5 text-xs font-semibold text-destructive">
                  Archived Record
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                <User className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                {requesterInfo.fullName}
              </span>
              {requesterInfo.email && (
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                  {requesterInfo.email}
                </span>
              )}
              {requesterInfo.contactNumber && (
                <span className="inline-flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                  {requesterInfo.contactNumber}
                </span>
              )}
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                Submitted {formatManilaTimestamp(request.created_at)}
              </span>
            </div>
          </div>

          {request.claim_date && (
            <div className="rounded-lg border border-success/30 bg-success/10 px-4 py-2.5 text-left sm:text-right">
              <p className="text-xs font-semibold tracking-wider text-success uppercase">
                Scheduled Claim Date
              </p>
              <p className="mt-0.5 inline-flex items-center gap-1.5 text-sm font-bold text-foreground">
                <CalendarDays
                  className="h-4 w-4 text-success"
                  aria-hidden="true"
                />
                {formatReadableDate(request.claim_date)}
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Two-Column Inspection Layout */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Column: Request Details & Uploaded Documents */}
        <div className="space-y-6 lg:col-span-7">
          {/* Request Form Details */}
          <section className="rounded-2xl border border-border bg-card p-6 shadow-xs">
            <div className="flex items-center gap-2 border-b border-border pb-3">
              <ClipboardList
                className="h-4 w-4 text-primary"
                aria-hidden="true"
              />
              <h2 className="text-base font-bold text-foreground">
                Submitted Request Information
              </h2>
            </div>

            {isCertificateServiceType(request.service_type) ? (
              <div className="mt-4 space-y-4">
                {certificateEntries.length > 1 && (
                  <div className="inline-flex items-center gap-2 rounded-lg bg-secondary px-3 py-1 text-xs font-semibold text-secondary-foreground">
                    <span>
                      {certificateEntries.length} Certificates (Grouped Request)
                    </span>
                  </div>
                )}

                {certificateEntries.length > 1 ? (
                  certificateEntries.map((entry, idx) => (
                    <div
                      key={`${request.id}-cert-detail-${idx}`}
                      className="rounded-xl border border-border bg-muted/20 p-4"
                    >
                      <p className="mb-3 text-xs font-bold uppercase tracking-wider text-primary">
                        Certificate #{idx + 1} — {entry.subjectName}
                      </p>
                      <dl className="grid gap-4 sm:grid-cols-2">
                        {entry.pairs.map((pair) => (
                          <div
                            key={`${idx}-${pair.label}`}
                            className={pair.fullWidth ? "sm:col-span-2" : undefined}
                          >
                            <dt className="text-xs font-medium text-muted-foreground">
                              {pair.label}
                            </dt>
                            <dd className="mt-0.5 text-sm font-medium text-foreground">
                              {pair.value}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  ))
                ) : (
                  <dl className="grid gap-4 sm:grid-cols-2">
                    {(certificateEntries[0]?.pairs ?? []).map((pair) => (
                      <div
                        key={pair.label}
                        className={pair.fullWidth ? "sm:col-span-2" : undefined}
                      >
                        <dt className="text-xs font-medium text-muted-foreground">
                          {pair.label}
                        </dt>
                        <dd className="mt-0.5 text-sm font-medium text-foreground">
                          {pair.value}
                        </dd>
                      </div>
                    ))}
                  </dl>
                )}
              </div>
            ) : (
              <div className="mt-4 space-y-4">
                {resolvedIntentionEntries.length > 1 && (
                  <div className="inline-flex items-center gap-2 rounded-lg bg-secondary px-3 py-1 text-xs font-semibold text-secondary-foreground">
                    <span>
                      {resolvedIntentionEntries.length} Scheduled Mass
                      Intentions (Grouped Request)
                    </span>
                  </div>
                )}

                {resolvedIntentionEntries.map((entry, idx) => {
                  const slot = entry.massScheduleId
                    ? scheduleMap.get(entry.massScheduleId)
                    : undefined;
                  return (
                    <div
                      key={`${entry.massDate}-${entry.massScheduleId}-${idx}`}
                      className="rounded-xl border border-border bg-muted/20 p-4"
                    >
                      {resolvedIntentionEntries.length > 1 && (
                        <p className="mb-3 text-xs font-bold uppercase tracking-wider text-primary">
                          Intention #{idx + 1}
                        </p>
                      )}
                      <dl className="grid gap-4 sm:grid-cols-2">
                        <div>
                          <dt className="text-xs font-medium text-muted-foreground">
                            Intention Type
                          </dt>
                          <dd className="mt-0.5 text-sm font-semibold text-foreground">
                            {formatIntentionTypeLabel(entry.intentionType)}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs font-medium text-muted-foreground">
                            Preferred Mass Date &amp; Schedule
                          </dt>
                          <dd className="mt-0.5 text-sm font-medium text-foreground">
                            {entry.massDate
                              ? formatReadableDate(entry.massDate)
                              : "TBD"}
                            {slot ? (
                              <span className="block text-xs text-muted-foreground">
                                {format24hTimeTo12h(slot.mass_time)} ·{" "}
                                {slot.label}
                                {!slot.label
                                  .toLowerCase()
                                  .includes(slot.language.toLowerCase())
                                  ? ` (${slot.language})`
                                  : ""}
                              </span>
                            ) : entry.massScheduleLabel ? (
                              <span className="block text-xs text-muted-foreground">
                                {entry.massScheduleLabel}
                              </span>
                            ) : null}
                          </dd>
                        </div>
                        <div className="sm:col-span-2">
                          <dt className="text-xs font-medium text-muted-foreground">
                            Intention Names
                          </dt>
                          <dd className="mt-1 whitespace-pre-wrap rounded-lg border border-border bg-card p-3 text-sm text-foreground">
                            {entry.intentionNames}
                          </dd>
                        </div>
                        <div className="sm:col-span-2">
                          <dt className="text-xs font-medium text-muted-foreground">
                            Additional Notes
                          </dt>
                          <dd className="mt-0.5 text-sm text-foreground">
                            {entry.additionalNotes || "None provided"}
                          </dd>
                        </div>
                      </dl>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Uploaded Supporting Documents */}
          <section className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileText
                  className="h-4 w-4 text-primary"
                  aria-hidden="true"
                />
                <h2 className="text-base font-bold text-foreground">
                  Uploaded Requirements ({docSummaryCounts.total})
                </h2>
              </div>
              {docSummaryCounts.total > 0 && (
                <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                  <span>{docSummaryCounts.accepted} accepted</span>
                  <span>·</span>
                  <span>{docSummaryCounts.rejected} rejected</span>
                  <span>·</span>
                  <span>{docSummaryCounts.pending} pending</span>
                </div>
              )}
            </div>

            {documentItems.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">
                {request.service_type === "mass_intention"
                  ? "Mass Intention requests do not require uploaded documents."
                  : isWalkIn
                  ? "Walk-In Kiosk request — no uploaded ID photo. Inspect the visitor's physical government ID at the parish counter."
                  : "No uploaded files attached to this request."}
              </div>
            ) : (
              (() => {
                const slotDocIds = new Map<string, string[]>();
                for (const doc of documentItems) {
                  const slotKey = extractDocumentSlotKey(doc.label);
                  const list = slotDocIds.get(slotKey) ?? [];
                  list.push(doc.id);
                  slotDocIds.set(slotKey, list);
                }

                return (
                  <div className="space-y-4">
                    {documentItems.map((doc) => {
                      const idsForSlot =
                        slotDocIds.get(extractDocumentSlotKey(doc.label)) ?? [];
                      return (
                        <DocumentReviewCard
                          key={doc.id}
                          doc={doc}
                          canReview={canReview}
                          isLatest={idsForSlot[idsForSlot.length - 1] === doc.id}
                          showUploadOrderBadge={idsForSlot.length > 1}
                        />
                      );
                    })}
                  </div>
                );
              })()
            )}
          </section>
        </div>

        {/* Right Column: Walk-In Counter / Review Decision / Outcome + Audit Trail */}
        <div className="space-y-6 lg:col-span-5">
          {isWalkIn &&
            request.queue_number &&
            request.queue_status &&
            !isArchived &&
            request.status !== "completed" &&
            request.status !== "declined" &&
            request.status !== "expired" &&
            request.status !== "cancelled" && (
              <WalkInCounterControls
                requestId={request.id}
                referenceNo={request.reference_no}
                queueNumber={request.queue_number}
                queueStatus={request.queue_status}
                serviceType={request.service_type}
              />
            )}

          {canReview ? (
            <ReviewDecisionForm
              requestId={request.id}
              currentStatus={request.status}
              serviceType={request.service_type}
              isWalkIn={isWalkIn}
              todayIso={todayIso}
              earliestClaimDateIso={earliestClaimDateIso}
              defaultClaimDateIso={defaultClaimDateIso}
              upcomingValidDates={upcomingValidDates}
              processingWorkingDays={processingWorkingDays}
              officeHours={schedulingCtx.officeHours}
              closedDates={schedulingCtx.closedDates}
              approvalBlockedReason={approvalBlockedReason}
            />
          ) : (
            <section className="space-y-4 rounded-2xl border border-border bg-card p-6 shadow-xs">
              <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
                <h2 className="text-base font-bold text-foreground">
                  Review Outcome
                </h2>
                <span
                  className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${REQUEST_STATUS_BADGE[request.status]}`}
                >
                  {formatRequestStatus(request.status)}
                </span>
              </div>

              {request.status === "approved" && (
                <div className="space-y-3 rounded-xl border border-success/30 bg-success/10 p-3.5 text-xs">
                  <div className="flex items-start gap-2.5 text-success">
                    <CheckCircle2
                      className="mt-0.5 h-4 w-4 shrink-0"
                      aria-hidden="true"
                    />
                    <div>
                      <p className="font-semibold">
                        Approved for Parish Claiming
                      </p>
                      <p className="mt-0.5 text-foreground/80">
                        Scheduled claim date:{" "}
                        <strong>
                          {request.claim_date
                            ? formatReadableDate(request.claim_date)
                            : "TBD"}
                        </strong>
                        .
                      </p>
                    </div>
                  </div>

                  {ticketRow ? (
                    <div className="space-y-2 rounded-lg border border-border bg-card p-3 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-mono font-bold text-primary">
                          <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                          {ticketRow.ticket_code}
                        </span>
                        <span
                          className={`rounded-md px-2 py-0.5 text-xs font-semibold ${TICKET_STATUS_BADGE[ticketRow.status]}`}
                        >
                          Ticket: {formatRequestStatus(ticketRow.status)}
                        </span>
                      </div>
                      <p className="text-muted-foreground">
                        Valid Until:{" "}
                        <span className="font-medium text-foreground">
                          {formatManilaTimestamp(ticketRow.valid_until)}
                        </span>
                      </p>
                      <Link
                        href="/staff/scanner"
                        className="inline-flex items-center gap-1.5 font-semibold text-primary hover:underline"
                      >
                        <ScanQrCode className="h-3.5 w-3.5" aria-hidden="true" />
                        Verify on QR Scanner
                      </Link>
                    </div>
                  ) : (
                    <div className="rounded-lg border border-border bg-card p-3 text-xs">
                      <p className="text-muted-foreground">
                        No QR ticket has been issued for this approved request yet.
                      </p>
                      <IssueTicketButton requestId={request.id} />
                    </div>
                  )}
                </div>
              )}

              {(request.status === "completed" || request.status === "expired") &&
                ticketRow && (
                  <div className="space-y-1.5 rounded-xl border border-border bg-muted/50 p-3.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-mono font-bold text-primary">
                        <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                        {ticketRow.ticket_code}
                      </span>
                      <span
                        className={`rounded-md px-2 py-0.5 text-xs font-semibold ${TICKET_STATUS_BADGE[ticketRow.status]}`}
                      >
                        Ticket: {formatRequestStatus(ticketRow.status)}
                      </span>
                    </div>
                    {ticketRow.scanned_at && (
                      <p className="text-muted-foreground">
                        Claimed {formatManilaTimestamp(ticketRow.scanned_at)}
                        {ticketScanner ? ` by ${ticketScanner.full_name}` : ""}
                      </p>
                    )}
                    {typeof ticketRow.amount_received === "number" && (
                      <p className="text-muted-foreground">
                        Counter Settlement: PHP{" "}
                        {ticketRow.amount_received.toFixed(2)}
                      </p>
                    )}
                  </div>
                )}

              {request.status === "returned" && (
                <div className="rounded-xl border border-warning/30 bg-warning/10 p-3.5 text-xs text-foreground">
                  <p className="font-semibold text-warning">
                    Returned to Parishioner for Corrections
                  </p>
                  <p className="mt-1 text-muted-foreground">
                    {isCertificateServiceType(request.service_type)
                      ? "Once the parishioner re-uploads a clear document, this request will return to Under Review for another check."
                      : "Once the parishioner updates their Mass Intention details or schedule, this request will return to Under Review for another check."}
                  </p>
                </div>
              )}

              <dl className="space-y-3 text-sm">
                <div>
                  <dt className="text-xs font-medium text-muted-foreground">
                    Reviewed By
                  </dt>
                  <dd className="mt-0.5 font-medium text-foreground">
                    {reviewer?.full_name ?? "—"}
                    {request.reviewed_at && (
                      <span className="block text-xs font-normal text-muted-foreground">
                        {formatManilaTimestamp(request.reviewed_at)}
                      </span>
                    )}
                  </dd>
                </div>

                <div>
                  <dt className="text-xs font-medium text-muted-foreground">
                    Staff Remarks
                  </dt>
                  <dd className="mt-1 whitespace-pre-wrap rounded-lg border border-border bg-muted/40 p-3 text-xs text-foreground">
                    {request.staff_remarks ?? "No remarks recorded."}
                  </dd>
                </div>
              </dl>
            </section>
          )}

          {/* Per-Request Audit History (Admin Only via RLS) */}
          <section className="space-y-3 rounded-2xl border border-border bg-card p-6 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <h2 className="inline-flex items-center gap-2 text-sm font-bold text-foreground">
                <History className="h-4 w-4 text-primary" aria-hidden="true" />
                Request Audit History
              </h2>
              {isAdminRole(user.role) && (
                <Link
                  href={`/staff/audit-logs?q=${encodeURIComponent(request.reference_no)}`}
                  className="text-xs font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
                >
                  Full Log
                </Link>
              )}
            </div>

            {!isAdminRole(user.role) ? (
              <div className="flex items-start gap-2.5 rounded-xl border border-border bg-muted/40 p-3.5 text-xs text-muted-foreground">
                <ShieldCheck
                  className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <span>
                  Every status transition on this request is recorded
                  automatically. Detailed audit log inspection is restricted to
                  Parish Administrators.
                </span>
              </div>
            ) : auditLogs.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No audit entries found for this request yet.
              </p>
            ) : (
              <ol className="space-y-3">
                {auditLogs.map((log) => {
                  const actor = log.actor_id
                    ? profileMap.get(log.actor_id)
                    : undefined;
                  return (
                    <li
                      key={log.id}
                      className="rounded-xl border border-border bg-background/60 p-3 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <span className="font-semibold text-foreground">
                          {formatRequestStatus(log.action)}
                        </span>
                        <span className="text-muted-foreground">
                          {formatManilaTimestamp(log.created_at)}
                        </span>
                      </div>
                      {(log.old_status || log.new_status) && (
                        <p className="mt-1 text-muted-foreground">
                          {log.old_status
                            ? formatRequestStatus(log.old_status)
                            : "None"}{" "}
                          →{" "}
                          <span className="font-medium text-foreground">
                            {log.new_status
                              ? formatRequestStatus(log.new_status)
                              : "—"}
                          </span>
                        </p>
                      )}
                      <p className="mt-1 text-muted-foreground">
                        Actor:{" "}
                        <span className="font-medium text-foreground">
                          {actor?.full_name ?? "System"}
                        </span>
                        {actor?.role ? ` (${actor.role})` : ""}
                      </p>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>
        </div>
      </div>
    </PortalShell>
  );
}
