import * as React from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  History,
  Search,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { PortalShell } from "@/components/portal/portal-shell";
import {
  fetchProfileMap,
  requireStaffPageUser,
} from "@/lib/supabase/staff-queries";
import { createClient } from "@/lib/supabase/server";
import {
  formatManilaTimestamp,
  formatRequestStatus,
  formatServiceTypeLabel,
} from "@/lib/utils/requests-display";
import { formatReadableDate } from "@/lib/utils/scheduling";
import type { Database, Json, ServiceType } from "@/types/database";

export const dynamic = "force-dynamic";

type AuditLogRow = Database["public"]["Tables"]["audit_logs"]["Row"];

interface RequestRefSummary {
  id: string;
  reference_no: string;
  service_type: ServiceType;
}

interface AuditLogsPageProps {
  searchParams: Promise<{
    action?: string;
    q?: string;
  }>;
}

function readMetadataObject(metadata: Json): Record<string, Json> | null {
  if (metadata && typeof metadata === "object" && !Array.isArray(metadata)) {
    return metadata as Record<string, Json>;
  }
  return null;
}

function readMetadataString(
  obj: Record<string, Json> | null,
  keys: string[]
): string | null {
  if (!obj) return null;
  for (const key of keys) {
    const val = obj[key];
    if (typeof val === "string" && val.trim().length > 0) {
      return val.trim();
    }
  }
  return null;
}

export default async function StaffAuditLogsPage({
  searchParams,
}: AuditLogsPageProps): Promise<React.ReactElement> {
  const user = await requireStaffPageUser("/staff/audit-logs");
  const rawParams = await searchParams;
  const actionFilter = (rawParams.action ?? "all").trim();
  const searchQuery = (rawParams.q ?? "").trim();

  if (user.role !== "admin") {
    return (
      <PortalShell user={user} contentClassName="min-w-0 w-full flex-1 space-y-6">
        <div className="flex flex-col items-start gap-4 rounded-2xl border border-warning/30 bg-card p-6 shadow-xs sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-warning/15 text-warning">
              <ShieldAlert className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="space-y-1">
              <h1 className="text-lg font-bold text-foreground">
                Administrator Access Required
              </h1>
              <p className="max-w-xl text-sm text-muted-foreground">
                Parish audit logs record all staff actions and status changes
                and are restricted to Parish Administrators under RA 10173
                governance. You can still review and schedule requests from the
                Staff Portal.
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
      </PortalShell>
    );
  }

  const supabase = await createClient();

  if (!supabase) {
    return (
      <PortalShell user={user} contentClassName="min-w-0 w-full flex-1 space-y-6">
        <div className="rounded-2xl border border-destructive/30 bg-destructive/10 p-6 text-sm text-destructive">
          <p className="font-semibold">Unable to connect to parish database</p>
          <p className="mt-1">
            Supabase client configuration is unavailable. Please verify your
            environment settings.
          </p>
        </div>
      </PortalShell>
    );
  }

  const { data: logsData, error: logsError } = await supabase
    .from("audit_logs")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(150);

  if (logsError) {
    return (
      <PortalShell user={user} contentClassName="min-w-0 w-full flex-1 space-y-6">
        <div className="flex items-start gap-3 rounded-2xl border border-destructive/30 bg-destructive/10 p-6 text-sm text-destructive">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">Could not load audit logs</p>
            <p className="mt-1">{logsError.message}</p>
          </div>
        </div>
      </PortalShell>
    );
  }

  const logs = (logsData ?? []) as AuditLogRow[];

  const actorIds = logs
    .map((log) => log.actor_id)
    .filter((id): id is string => Boolean(id));

  const requestEntityIds = Array.from(
    new Set(
      logs
        .filter(
          (log) =>
            (log.entity === "service_requests" ||
              log.entity === "service_request") &&
            log.entity_id
        )
        .map((log) => log.entity_id)
    )
  );

  const [profileMap, requestsRes] = await Promise.all([
    fetchProfileMap(supabase, actorIds),
    requestEntityIds.length > 0
      ? supabase
          .from("service_requests")
          .select("id, reference_no, service_type")
          .in("id", requestEntityIds)
      : Promise.resolve({ data: [] as RequestRefSummary[], error: null }),
  ]);

  const requestMap = new Map<string, RequestRefSummary>(
    ((requestsRes.data ?? []) as RequestRefSummary[]).map((req) => [req.id, req])
  );

  const distinctActions = Array.from(
    new Set(logs.map((log) => log.action).filter(Boolean))
  ).sort();

  const searchLower = searchQuery.toLowerCase();
  const filteredLogs = logs.filter((log) => {
    if (actionFilter && actionFilter !== "all" && log.action !== actionFilter) {
      return false;
    }

    if (!searchLower) {
      return true;
    }

    const actor = log.actor_id ? profileMap.get(log.actor_id) : undefined;
    const req = log.entity_id ? requestMap.get(log.entity_id) : undefined;
    const metadataText = log.metadata ? JSON.stringify(log.metadata) : "";

    return (
      log.action.toLowerCase().includes(searchLower) ||
      log.entity.toLowerCase().includes(searchLower) ||
      log.entity_id.toLowerCase().includes(searchLower) ||
      (log.old_status ?? "").toLowerCase().includes(searchLower) ||
      (log.new_status ?? "").toLowerCase().includes(searchLower) ||
      (req?.reference_no ?? "").toLowerCase().includes(searchLower) ||
      (actor?.full_name ?? "").toLowerCase().includes(searchLower) ||
      (actor?.email ?? "").toLowerCase().includes(searchLower) ||
      metadataText.toLowerCase().includes(searchLower)
    );
  });

  return (
    <PortalShell user={user} contentClassName="min-w-0 w-full flex-1 space-y-6">
      {/* Header */}
      <header className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wider text-primary uppercase">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Administrator Governance &amp; Security
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Parish Audit Logs
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Immutable activity trail of request submissions, reviews,
            scheduled claim dates, and remarks (latest 150 entries).
          </p>
        </div>

        <div className="text-xs text-muted-foreground">
          Showing{" "}
          <span className="font-semibold text-foreground">
            {filteredLogs.length}
          </span>{" "}
          of {logs.length} recorded events
        </div>
      </header>

      {/* Filter Bar */}
      <form
        method="GET"
        action="/staff/audit-logs"
        className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 shadow-xs sm:flex-row sm:items-center"
      >
        <search aria-label="Search parish audit logs" className="relative flex-1">
          <label htmlFor="audit-search" className="sr-only">
            Search audit logs
          </label>
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            id="audit-search"
            type="search"
            name="q"
            defaultValue={searchQuery}
            placeholder="Search reference no., actor name/email, action, or remarks..."
            className="h-9 w-full rounded-lg border border-input bg-background pr-3 pl-9 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </search>

        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="audit-action-filter" className="sr-only">
            Filter by audit action
          </label>
          <select
            id="audit-action-filter"
            name="action"
            defaultValue={actionFilter}
            className="h-9 rounded-lg border border-input bg-background px-3 text-xs font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <option value="all">All Actions</option>
            {distinctActions.map((act) => (
              <option key={act} value={act}>
                {formatRequestStatus(act)}
              </option>
            ))}
          </select>

          <button
            type="submit"
            className="inline-flex h-9 items-center rounded-lg bg-primary px-4 text-xs font-semibold text-primary-foreground shadow-xs transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Apply
          </button>

          {(searchQuery || actionFilter !== "all") && (
            <Link
              href="/staff/audit-logs"
              className="inline-flex h-9 items-center rounded-lg border border-border bg-background px-3 text-xs font-medium text-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Reset
            </Link>
          )}
        </div>
      </form>

      {/* Audit Entries */}
      {filteredLogs.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card p-12 text-center">
          <History
            className="h-9 w-9 text-muted-foreground"
            aria-hidden="true"
          />
          <h2 className="mt-3 text-base font-semibold text-foreground">
            No audit events matched
          </h2>
          <p className="mt-1 max-w-md text-sm text-muted-foreground">
            No audit entries match your current filter criteria.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-xs">
          <div
            tabIndex={0}
            role="region"
            aria-labelledby="audit-logs-caption"
            className="responsive-table-wrapper focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <table className="responsive-table text-xs">
              <caption id="audit-logs-caption" className="sr-only">
                Parish audit logs (latest 150 entries)
              </caption>
              <thead className="border-b border-border bg-muted text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                <tr>
                  <th scope="col" className="px-4 py-3">
                    Timestamp (Manila)
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Action
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Actor
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Target Request
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Transition &amp; Details
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredLogs.map((log) => {
                  const actor = log.actor_id
                    ? profileMap.get(log.actor_id)
                    : undefined;
                  const req = log.entity_id
                    ? requestMap.get(log.entity_id)
                    : undefined;
                  const meta = readMetadataObject(log.metadata);
                  const oldStatus =
                    log.old_status ??
                    readMetadataString(meta, [
                      "old_status",
                      "from_status",
                      "previous_status",
                    ]);
                  const newStatus =
                    log.new_status ??
                    readMetadataString(meta, [
                      "new_status",
                      "to_status",
                      "status",
                    ]);
                  const claimDate = readMetadataString(meta, ["claim_date"]);
                  const remarks = readMetadataString(meta, [
                    "staff_remarks",
                    "remarks",
                    "reason",
                  ]);

                  return (
                    <tr
                      key={log.id}
                      className="align-top transition-colors hover:bg-muted/30"
                    >
                      <th
                        scope="row"
                        className="whitespace-nowrap px-4 py-3.5 font-normal text-muted-foreground"
                      >
                        {formatManilaTimestamp(log.created_at)}
                      </th>

                      <td data-label="Action" className="px-4 py-3.5">
                        <span className="inline-flex rounded-md bg-secondary px-2 py-0.5 font-semibold text-secondary-foreground">
                          {formatRequestStatus(log.action)}
                        </span>
                      </td>

                      <td data-label="Actor" className="px-4 py-3.5">
                        <div className="w-full min-w-0 break-words sm:w-auto">
                          <p className="font-medium text-foreground">
                            {actor?.full_name ?? "System / Automated"}
                          </p>
                          <p className="text-[11px] break-all text-muted-foreground sm:break-words">
                            {actor?.email ?? "Database Trigger"}
                            {actor?.role ? ` (${actor.role})` : ""}
                          </p>
                        </div>
                      </td>

                      <td data-label="Target Request" className="px-4 py-3.5">
                        {req ? (
                          <div className="w-full min-w-0 break-words sm:w-auto">
                            <Link
                              href={`/staff/requests/${req.id}`}
                              className="rounded font-mono font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            >
                              {req.reference_no}
                            </Link>
                            <p className="text-[11px] text-muted-foreground">
                              {formatServiceTypeLabel(req.service_type)}
                            </p>
                          </div>
                        ) : (
                          <div className="w-full min-w-0 break-words sm:w-auto">
                            <span className="font-medium text-foreground">
                              {formatRequestStatus(log.entity)}
                            </span>
                            {log.entity_id && (
                              <p className="font-mono text-[11px] text-muted-foreground">
                                {log.entity_id.slice(0, 8)}...
                              </p>
                            )}
                          </div>
                        )}
                      </td>

                      <td
                        data-label="Transition & Details"
                        className="max-w-md px-4 py-3.5 text-foreground"
                      >
                        <div className="w-full min-w-0 space-y-1 break-words sm:w-auto">
                          {(oldStatus || newStatus) && (
                            <div className="flex flex-wrap items-center gap-1.5">
                              {oldStatus && (
                                <span className="rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
                                  {formatRequestStatus(oldStatus)}
                                </span>
                              )}
                              {oldStatus && newStatus && (
                                <span className="text-muted-foreground">→</span>
                              )}
                              {newStatus && (
                                <span className="rounded bg-info/15 px-1.5 py-0.5 text-[11px] font-semibold text-info">
                                  {formatRequestStatus(newStatus)}
                                </span>
                              )}
                            </div>
                          )}

                          {claimDate && (
                            <p className="text-[11px] text-success">
                              Claim Date: {formatReadableDate(claimDate)}
                            </p>
                          )}

                          {remarks && (
                            <p className="text-[11px] text-muted-foreground">
                              Remarks: {remarks}
                            </p>
                          )}

                          {!oldStatus &&
                            !newStatus &&
                            !claimDate &&
                            !remarks && (
                              <span className="text-[11px] text-muted-foreground">
                                —
                              </span>
                            )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </PortalShell>
  );
}
