import * as React from "react";
import { AlertCircle } from "lucide-react";
import { PortalShell } from "@/components/portal/portal-shell";
import { type QueueStatusFilter } from "@/components/staff/queue-filters";
import {
  StaffRequestQueue,
  type StaffQueueItem,
} from "@/components/staff/staff-request-queue";
import {
  fetchMassScheduleMap,
  fetchProfileMap,
  requireStaffPageUser,
} from "@/lib/supabase/staff-queries";
import { createClient } from "@/lib/supabase/server";
import { parsePositivePageParam } from "@/lib/utils/pagination";
import {
  isCertificateServiceType,
  readCertificateAllSubjectNames,
  readCertificateEntryCount,
  readCertificateSubjectName,
  readMassIntentionEntries,
  readPayloadString,
  resolveRequesterInfo,
} from "@/lib/utils/requests-display";
import type {
  Json,
  QueueStatus,
  RequestStatus,
  ServiceType,
  SubmissionChannel,
} from "@/types/database";

export const dynamic = "force-dynamic";

const QUEUE_FETCH_LIMIT = 500;

const ALLOWED_STATUS_FILTERS = new Set<QueueStatusFilter>([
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
  "certificates",
  "baptismal_cert",
  "mass_intention",
  "first_communion_cert",
  "confirmation_cert",
  "good_moral_cert",
  "permission_cert",
  "no_record_cert",
]);

interface QueueRequestRow {
  id: string;
  reference_no: string;
  service_type: ServiceType;
  status: RequestStatus;
  user_id: string | null;
  submission_channel: SubmissionChannel;
  walk_in_full_name: string | null;
  walk_in_contact_number: string | null;
  walk_in_email: string | null;
  queue_number: string | null;
  queue_status: QueueStatus | null;
  mass_date: string | null;
  mass_schedule_id: string | null;
  claim_date: string | null;
  staff_remarks: string | null;
  form_payload: Json;
  created_at: string;
}

interface StaffRequestsPageProps {
  searchParams: Promise<{
    status?: string;
    service?: string;
    q?: string;
    page?: string;
  }>;
}

export default async function StaffRequestsPage({
  searchParams,
}: StaffRequestsPageProps): Promise<React.ReactElement> {
  const [rawParams, supabase] = await Promise.all([
    searchParams,
    createClient(),
  ]);

  const currentStatus: QueueStatusFilter =
    rawParams.status &&
    ALLOWED_STATUS_FILTERS.has(rawParams.status as QueueStatusFilter)
      ? (rawParams.status as QueueStatusFilter)
      : "needs_action";

  const currentService =
    rawParams.service && ALLOWED_SERVICE_FILTERS.has(rawParams.service)
      ? rawParams.service
      : "all";

  const currentSearch = (rawParams.q ?? "").trim();
  const currentPage = parsePositivePageParam(rawParams.page);

  if (!supabase) {
    const user = await requireStaffPageUser("/staff/requests");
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

  // Run auth verification and queue loading concurrently to eliminate sequential RTTs.
  // Postgres RLS (`service_requests_select_own_or_staff`) protects rows on the DB side.
  const [user, queuePayload] = await Promise.all([
    requireStaffPageUser("/staff/requests"),
    (async () => {
      const { data: rowsData, error: rowsError } = await supabase
        .from("service_requests")
        .select(
          "id, reference_no, service_type, status, user_id, submission_channel, walk_in_full_name, walk_in_contact_number, walk_in_email, queue_number, queue_status, mass_date, mass_schedule_id, claim_date, staff_remarks, form_payload, created_at"
        )
        .is("archived_at", null)
        .order("created_at", { ascending: false })
        .limit(QUEUE_FETCH_LIMIT);

      if (rowsError) {
        return {
          error: rowsError.message,
          rows: [] as QueueRequestRow[],
          profileMap: new Map(),
          scheduleMap: new Map(),
        };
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

      return {
        error: null as string | null,
        rows: baseRows,
        profileMap,
        scheduleMap,
      };
    })(),
  ]);

  if (queuePayload.error) {
    return (
      <PortalShell user={user} contentClassName="min-w-0 w-full flex-1 space-y-6">
        <div className="flex items-start gap-3 rounded-2xl border border-destructive/30 bg-destructive/10 p-6 text-sm text-destructive">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">Could not load review queue</p>
            <p className="mt-1">{queuePayload.error}</p>
          </div>
        </div>
      </PortalShell>
    );
  }

  const items: StaffQueueItem[] = queuePayload.rows.map((req) => {
    const requester = resolveRequesterInfo(req, queuePayload.profileMap);
    const schedule = req.mass_schedule_id
      ? queuePayload.scheduleMap.get(req.mass_schedule_id)
      : undefined;
    const entries =
      req.service_type === "mass_intention"
        ? readMassIntentionEntries(req.form_payload, {
            massDate: req.mass_date,
            massScheduleId: req.mass_schedule_id,
          })
        : [];
    const combinedIntentionNames =
      entries.length > 0
        ? entries.map((e) => e.intentionNames).join(", ")
        : readPayloadString(req.form_payload, "intention_names", "");

    return {
      id: req.id,
      referenceNo: req.reference_no,
      serviceType: req.service_type,
      status: req.status,
      submissionChannel: req.submission_channel,
      queueNumber: req.queue_number,
      queueStatus: req.queue_status,
      massDate: req.mass_date,
      claimDate: req.claim_date,
      staffRemarks: req.staff_remarks,
      createdAt: req.created_at,
      requesterName: requester.fullName,
      requesterEmail: requester.email,
      requesterContact: requester.contactNumber,
      subjectName: readCertificateSubjectName(req.form_payload),
      allSubjectNames: isCertificateServiceType(req.service_type)
        ? readCertificateAllSubjectNames(req.form_payload)
        : "",
      certificateCount: isCertificateServiceType(req.service_type)
        ? readCertificateEntryCount(req.form_payload)
        : 0,
      purpose: readPayloadString(req.form_payload, "purpose"),
      intentionType:
        entries[0]?.intentionType ??
        readPayloadString(req.form_payload, "intention_type"),
      intentionNames: combinedIntentionNames,
      intentionCount: Math.max(entries.length, 1),
      massTime: schedule?.mass_time ?? null,
      massLabel: schedule?.label ?? null,
    };
  });

  return (
    <PortalShell user={user} contentClassName="min-w-0 w-full flex-1 space-y-6">
      <StaffRequestQueue
        items={items}
        initialStatus={currentStatus}
        initialService={currentService}
        initialSearch={currentSearch}
        initialPage={currentPage}
        isTruncated={items.length >= QUEUE_FETCH_LIMIT}
      />
    </PortalShell>
  );
}
