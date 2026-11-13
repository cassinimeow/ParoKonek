import * as React from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  CalendarDays,
  Inbox,
  Mail,
  Phone,
  User,
} from "lucide-react";
import { PortalShell } from "@/components/portal/portal-shell";
import { QueueFilters } from "@/components/staff/queue-filters";
import {
  fetchMassScheduleMap,
  fetchProfileMap,
  requireStaffPageUser,
} from "@/lib/supabase/staff-queries";
import { createClient } from "@/lib/supabase/server";
import {
  format24hTimeTo12h,
  formatIntentionTypeLabel,
  formatManilaTimestamp,
  formatRequestStatus,
  formatServiceTypeLabel,
  readPayloadString,
  REQUEST_STATUS_BADGE,
} from "@/lib/utils/requests-display";
import { formatReadableDate } from "@/lib/utils/scheduling";
import type { Json, RequestStatus, ServiceType } from "@/types/database";

export const dynamic = "force-dynamic";

const ALLOWED_STATUS_FILTERS = new Set([
  "needs_action",
  "pending",
  "under_review",
  "returned",
  "approved",
  "declined",
  "completed",
  "all",
]);

const ALLOWED_SERVICE_FILTERS = new Set([
  "all",
  "baptismal_cert",
  "mass_intention",
]);

interface QueueRequestRow {
  id: string;
  reference_no: string;
  service_type: ServiceType;
  status: RequestStatus;
  user_id: string;
  mass_date: string | null;
  mass_schedule_id: string | null;
  claim_date: string | null;
  staff_remarks: string | null;
  form_payload: Json;
  created_at: string;
  updated_at: string;
}

interface StaffRequestsPageProps {
  searchParams: Promise<{
    status?: string;
    service?: string;
    q?: string;
  }>;
}

export default async function StaffRequestsPage({
  searchParams,
}: StaffRequestsPageProps): Promise<React.ReactElement> {
  const user = await requireStaffPageUser("/staff/requests");
  const rawParams = await searchParams;

  const currentStatus =
    rawParams.status && ALLOWED_STATUS_FILTERS.has(rawParams.status)
      ? rawParams.status
      : "needs_action";

  const currentService =
    rawParams.service && ALLOWED_SERVICE_FILTERS.has(rawParams.service)
      ? rawParams.service
      : "all";

  const currentSearch = (rawParams.q ?? "").trim();

  const supabase = await createClient();

  if (!supabase) {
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

  let query = supabase
    .from("service_requests")
    .select(
      "id, reference_no, service_type, status, user_id, mass_date, mass_schedule_id, claim_date, staff_remarks, form_payload, created_at, updated_at"
    )
    .is("archived_at", null)
    .order("created_at", { ascending: false })
    .limit(250);

  if (currentStatus === "needs_action") {
    query = query.in("status", ["pending", "under_review"]);
  } else if (currentStatus !== "all") {
    query = query.eq("status", currentStatus as RequestStatus);
  }

  if (currentService !== "all") {
    query = query.eq("service_type", currentService as ServiceType);
  }

  const { data: rowsData, error: rowsError } = await query;

  if (rowsError) {
    return (
      <PortalShell user={user} contentClassName="min-w-0 w-full flex-1 space-y-6">
        <div className="flex items-start gap-3 rounded-2xl border border-destructive/30 bg-destructive/10 p-6 text-sm text-destructive">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">Could not load review queue</p>
            <p className="mt-1">{rowsError.message}</p>
          </div>
        </div>
      </PortalShell>
    );
  }

  const baseRows = (rowsData ?? []) as QueueRequestRow[];
  const [profileMap, scheduleMap] = await Promise.all([
    fetchProfileMap(
      supabase,
      baseRows.map((row) => row.user_id)
    ),
    fetchMassScheduleMap(
      supabase,
      baseRows
        .map((row) => row.mass_schedule_id)
        .filter((id): id is string => Boolean(id))
    ),
  ]);

  const searchLower = currentSearch.toLowerCase();
  const filteredRows = searchLower
    ? baseRows.filter((row) => {
        const requester = profileMap.get(row.user_id);
        const refMatch = row.reference_no.toLowerCase().includes(searchLower);
        const nameMatch = (requester?.full_name ?? "")
          .toLowerCase()
          .includes(searchLower);
        const emailMatch = (requester?.email ?? "")
          .toLowerCase()
          .includes(searchLower);
        const payloadName =
          row.service_type === "baptismal_cert"
            ? readPayloadString(row.form_payload, "baptized_full_name", "")
            : readPayloadString(row.form_payload, "intention_names", "");
        const payloadMatch = payloadName.toLowerCase().includes(searchLower);
        return refMatch || nameMatch || emailMatch || payloadMatch;
      })
    : baseRows;

  return (
    <PortalShell user={user} contentClassName="min-w-0 w-full flex-1 space-y-6">
      {/* Page Header */}
      <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold tracking-wider text-primary uppercase">
            Staff Verification & Scheduling
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Service Request Review Queue
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Filter requests by status or service, inspect uploaded documents, and
            issue approvals with scheduled claim dates.
          </p>
        </div>

        <div className="text-xs text-muted-foreground">
          Showing{" "}
          <span className="font-semibold text-foreground">
            {filteredRows.length}
          </span>{" "}
          {filteredRows.length === 1 ? "request" : "requests"} (newest first)
        </div>
      </header>

      {/* Filter & Search Bar */}
      <QueueFilters
        currentStatus={currentStatus}
        currentService={currentService}
        currentSearch={currentSearch}
      />

      {/* Request List */}
      {filteredRows.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card p-12 text-center">
          <Inbox className="h-9 w-9 text-muted-foreground" aria-hidden="true" />
          <h2 className="mt-3 text-base font-semibold text-foreground">
            No matching requests found
          </h2>
          <p className="mt-1 max-w-md text-sm text-muted-foreground">
            {currentSearch ||
            currentService !== "all" ||
            currentStatus !== "all"
              ? "Try clearing your search term or switching to another status tab."
              : "No service requests have been submitted yet."}
          </p>
          {(currentSearch ||
            currentService !== "all" ||
            currentStatus !== "all") && (
            <Link
              href="/staff/requests?status=all"
              className="mt-4 inline-flex h-9 items-center rounded-lg border border-border bg-background px-4 text-xs font-semibold text-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              View All Requests
            </Link>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredRows.map((req) => {
            const requester = profileMap.get(req.user_id);
            const schedule = req.mass_schedule_id
              ? scheduleMap.get(req.mass_schedule_id)
              : undefined;

            return (
              <article
                key={req.id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-border bg-card p-5 shadow-xs transition-colors hover:border-primary/40 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 space-y-2">
                  {/* Top Badges */}
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-bold text-primary">
                      {req.reference_no}
                    </span>
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${REQUEST_STATUS_BADGE[req.status]}`}
                    >
                      {formatRequestStatus(req.status)}
                    </span>
                    <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-foreground">
                      {formatServiceTypeLabel(req.service_type)}
                    </span>
                    {req.claim_date && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-success/15 px-2 py-0.5 text-xs font-semibold text-success">
                        <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                        Claim: {formatReadableDate(req.claim_date)}
                      </span>
                    )}
                  </div>

                  {/* Service Summary */}
                  {req.service_type === "baptismal_cert" ? (
                    <p className="text-sm text-foreground">
                      <span className="text-muted-foreground">
                        Baptized Person:{" "}
                      </span>
                      <span className="font-semibold">
                        {readPayloadString(
                          req.form_payload,
                          "baptized_full_name"
                        )}
                      </span>
                      <span className="text-muted-foreground"> · Purpose: </span>
                      <span>
                        {readPayloadString(req.form_payload, "purpose")}
                      </span>
                    </p>
                  ) : (
                    <p className="text-sm text-foreground">
                      <span className="font-semibold">
                        {formatIntentionTypeLabel(
                          readPayloadString(req.form_payload, "intention_type")
                        )}
                      </span>
                      <span className="text-muted-foreground">
                        {" "}
                        · Mass Date:{" "}
                      </span>
                      <span className="font-medium">
                        {req.mass_date
                          ? formatReadableDate(req.mass_date)
                          : "TBD"}
                      </span>
                      {schedule && (
                        <span className="text-muted-foreground">
                          {" "}
                          ({format24hTimeTo12h(schedule.mass_time)} ·{" "}
                          {schedule.label})
                        </span>
                      )}
                    </p>
                  )}

                  {/* Requester & Timestamps */}
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1 text-foreground">
                      <User className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                      {requester?.full_name ?? "Parishioner"}
                    </span>
                    {requester?.email && (
                      <span className="inline-flex items-center gap-1">
                        <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                        {requester.email}
                      </span>
                    )}
                    {requester?.contact_number && (
                      <span className="inline-flex items-center gap-1">
                        <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                        {requester.contact_number}
                      </span>
                    )}
                    <span>
                      Submitted {formatManilaTimestamp(req.created_at)}
                    </span>
                  </div>

                  {req.staff_remarks && (
                    <p className="rounded-lg bg-muted/60 px-3 py-1.5 text-xs text-muted-foreground">
                      <span className="font-semibold text-foreground">
                        Latest Staff Remarks:{" "}
                      </span>
                      {req.staff_remarks}
                    </p>
                  )}
                </div>

                <div className="shrink-0">
                  <Link
                    href={`/staff/requests/${req.id}`}
                    className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-xs transition-colors hover:bg-primary/90 sm:w-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span>
                      {req.status === "pending" || req.status === "under_review"
                        ? "Review Request"
                        : "View Details"}
                    </span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </PortalShell>
  );
}
