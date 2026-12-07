import * as React from "react";
import Link from "next/link";
import { AlertCircle, ArrowLeft, ShieldAlert } from "lucide-react";
import { PortalShell } from "@/components/portal/portal-shell";
import {
  AuditLogsTable,
  type AuditLogEntry,
} from "@/components/staff/audit-logs-table";
import {
  fetchProfileMap,
  requireStaffPageUser,
} from "@/lib/supabase/staff-queries";
import { createClient } from "@/lib/supabase/server";
import { chunkArray, parsePositivePageParam } from "@/lib/utils/pagination";
import { isAdminRole } from "@/lib/utils/roles";
import type { Database, Json, ServiceType } from "@/types/database";

export const dynamic = "force-dynamic";

const AUDIT_LOGS_FETCH_LIMIT = 500;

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
    page?: string;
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
  const currentPage = parsePositivePageParam(rawParams.page);

  if (!isAdminRole(user.role)) {
    return (
      <PortalShell user={user} contentClassName="min-w-0 w-full flex-1 space-y-6">
        <div className="flex flex-col items-start gap-4 rounded-lg border border-warning/30 bg-card p-6 sm:flex-row sm:items-center sm:justify-between">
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
    .limit(AUDIT_LOGS_FETCH_LIMIT);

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

  const requestIdChunks = chunkArray(requestEntityIds, 80);
  const [profileMap, requestChunkResponses] = await Promise.all([
    fetchProfileMap(supabase, actorIds),
    requestIdChunks.length > 0
      ? Promise.all(
          requestIdChunks.map((chunk) =>
            supabase
              .from("service_requests")
              .select("id, reference_no, service_type")
              .in("id", chunk)
          )
        )
      : Promise.resolve([]),
  ]);

  const requestMap = new Map<string, RequestRefSummary>();
  for (const res of requestChunkResponses) {
    for (const req of (res.data ?? []) as RequestRefSummary[]) {
      requestMap.set(req.id, req);
    }
  }

  const entries: AuditLogEntry[] = logs.map((log) => {
    const actor = log.actor_id ? profileMap.get(log.actor_id) : undefined;
    const req = log.entity_id ? requestMap.get(log.entity_id) : undefined;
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
      readMetadataString(meta, ["new_status", "to_status", "status"]);
    const claimDate = readMetadataString(meta, ["claim_date"]);
    const remarks = readMetadataString(meta, [
      "staff_remarks",
      "remarks",
      "reason",
    ]);

    return {
      id: log.id,
      createdAt: log.created_at,
      action: log.action,
      entity: log.entity,
      entityId: log.entity_id,
      actorName: actor?.full_name ?? null,
      actorEmail: actor?.email ?? null,
      actorRole: actor?.role ?? null,
      targetRequestId: req?.id ?? null,
      targetReferenceNo: req?.reference_no ?? null,
      targetServiceType: req?.service_type ?? null,
      oldStatus,
      newStatus,
      claimDate,
      remarks,
      metadataSearchText: log.metadata ? JSON.stringify(log.metadata) : "",
    };
  });

  return (
    <PortalShell user={user} contentClassName="min-w-0 w-full flex-1 space-y-6">
      <AuditLogsTable
        entries={entries}
        initialAction={actionFilter}
        initialSearch={searchQuery}
        initialPage={currentPage}
        isTruncated={logs.length >= AUDIT_LOGS_FETCH_LIMIT}
      />
    </PortalShell>
  );
}
