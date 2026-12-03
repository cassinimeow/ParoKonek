import * as React from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  CalendarCheck,
  CalendarClock,
  CalendarCog,
  CheckCircle2,
  ClipboardList,
  Clock,
  FileCheck2,
  Inbox,
  Megaphone,
  RotateCcw,
  ScanQrCode,
  ShieldCheck,
  Users,
} from "lucide-react";
import { PortalShell } from "@/components/portal/portal-shell";
import {
  WalkInQueuePanel,
  type StaffWalkInQueueItem,
} from "@/components/staff/walk-in-queue-panel";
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
  isCertificateServiceType,
  readCertificateSubjectName,
  readMassIntentionEntries,
  REQUEST_STATUS_BADGE,
  resolveRequesterInfo,
} from "@/lib/utils/requests-display";
import { formatReadableDate, getManilaTodayIso } from "@/lib/utils/scheduling";
import type {
  Json,
  QueueStatus,
  RequestStatus,
  ServiceType,
  SubmissionChannel,
} from "@/types/database";

export const dynamic = "force-dynamic";

interface DashboardRequestRow {
  id: string;
  reference_no: string;
  service_type: ServiceType;
  status: RequestStatus;
  user_id: string | null;
  submission_channel: SubmissionChannel;
  walk_in_full_name: string | null;
  walk_in_contact_number: string | null;
  walk_in_email: string | null;
  queue_date: string | null;
  queue_seq: number | null;
  queue_number: string | null;
  queue_status: QueueStatus | null;
  mass_date: string | null;
  mass_schedule_id: string | null;
  claim_date: string | null;
  form_payload: Json;
  created_at: string;
  updated_at: string;
}

export default async function StaffDashboardPage(): Promise<React.ReactElement> {
  const supabase = await createClient();
  const todayIso = getManilaTodayIso();

  if (!supabase) {
    const user = await requireStaffPageUser("/staff");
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

  const [user, dashboardData] = await Promise.all([
    requireStaffPageUser("/staff"),
    (async () => {
      const { data: requestsData, error: requestsError } = await supabase
        .from("service_requests")
        .select(
          "id, reference_no, service_type, status, user_id, submission_channel, walk_in_full_name, walk_in_contact_number, walk_in_email, queue_date, queue_seq, queue_number, queue_status, mass_date, mass_schedule_id, claim_date, form_payload, created_at, updated_at"
        )
        .is("archived_at", null)
        .order("created_at", { ascending: false })
        .limit(200);

      if (requestsError) {
        return {
          error: requestsError.message,
          allRequests: [] as DashboardRequestRow[],
          recentIncoming: [] as DashboardRequestRow[],
          todaysClaims: [] as DashboardRequestRow[],
          upcomingClaims: [] as DashboardRequestRow[],
          profileMap: new Map(),
          scheduleMap: new Map(),
        };
      }

      const allRequests = (requestsData ?? []) as DashboardRequestRow[];
      const recentIncoming = allRequests
        .filter((r) => r.status === "pending" || r.status === "under_review")
        .slice(0, 5);

      const todaysClaims = allRequests
        .filter((r) => r.status === "approved" && r.claim_date === todayIso)
        .sort((a, b) => a.reference_no.localeCompare(b.reference_no));

      const upcomingClaims = allRequests
        .filter(
          (r) =>
            r.status === "approved" &&
            r.claim_date !== null &&
            r.claim_date > todayIso
        )
        .sort((a, b) => (a.claim_date ?? "").localeCompare(b.claim_date ?? ""))
        .slice(0, 6);

      const todaysQueued = allRequests.filter(
        (r) =>
          r.queue_date === todayIso &&
          Boolean(r.queue_number) &&
          Boolean(r.queue_status)
      );

      const displayedRows = [
        ...todaysQueued,
        ...recentIncoming,
        ...todaysClaims,
        ...upcomingClaims,
      ];
      const [profileMap, scheduleMap] = await Promise.all([
        fetchProfileMap(
          supabase,
          displayedRows.map((row) => row.user_id)
        ),
        fetchMassScheduleMap(
          supabase,
          displayedRows
            .map((row) => row.mass_schedule_id)
            .filter((id): id is string => Boolean(id))
        ),
      ]);

      return {
        error: null as string | null,
        allRequests,
        recentIncoming,
        todaysClaims,
        upcomingClaims,
        profileMap,
        scheduleMap,
      };
    })(),
  ]);

  if (dashboardData.error) {
    return (
      <PortalShell user={user} contentClassName="min-w-0 w-full flex-1 space-y-6">
        <div className="flex items-start gap-3 rounded-2xl border border-destructive/30 bg-destructive/10 p-6 text-sm text-destructive">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">Could not load staff dashboard</p>
            <p className="mt-1">{dashboardData.error}</p>
          </div>
        </div>
      </PortalShell>
    );
  }

  const {
    allRequests,
    recentIncoming,
    todaysClaims,
    upcomingClaims,
    profileMap,
    scheduleMap,
  } = dashboardData;

  const pendingCount = allRequests.filter((r) => r.status === "pending").length;
  const underReviewCount = allRequests.filter(
    (r) => r.status === "under_review"
  ).length;
  const returnedCount = allRequests.filter((r) => r.status === "returned").length;
  const approvedCount = allRequests.filter((r) => r.status === "approved").length;
  const needsActionCount = pendingCount + underReviewCount;

  const metrics = [
    {
      label: "Pending Review",
      count: pendingCount,
      hint: "Awaiting initial staff inspection",
      href: "/staff/requests?status=pending",
      icon: Clock,
      badgeClass: "bg-secondary text-secondary-foreground",
    },
    {
      label: "Under Review",
      count: underReviewCount,
      hint: "Currently being checked",
      href: "/staff/requests?status=under_review",
      icon: FileCheck2,
      badgeClass: "bg-info/15 text-info",
    },
    {
      label: "Returned",
      count: returnedCount,
      hint: "Waiting for parishioner update",
      href: "/staff/requests?status=returned",
      icon: RotateCcw,
      badgeClass: "bg-warning/15 text-warning",
    },
    {
      label: "Approved & Scheduled",
      count: approvedCount,
      hint: "Ready with scheduled claim date",
      href: "/staff/requests?status=approved",
      icon: CheckCircle2,
      badgeClass: "bg-success/15 text-success",
    },
  ];

  const renderRequestSubtitle = (req: DashboardRequestRow): string => {
    if (isCertificateServiceType(req.service_type)) {
      const person = readCertificateSubjectName(req.form_payload);
      return `For: ${person}`;
    }
    const entries = readMassIntentionEntries(req.form_payload, {
      massDate: req.mass_date,
      massScheduleId: req.mass_schedule_id,
    });
    const first = entries[0];
    const schedule = req.mass_schedule_id
      ? scheduleMap.get(req.mass_schedule_id)
      : undefined;
    const datePart = req.mass_date ? formatReadableDate(req.mass_date) : "TBD";
    const timePart = schedule
      ? `${format24hTimeTo12h(schedule.mass_time)}`
      : "";
    if (entries.length > 1) {
      return `${entries.length} Mass Intentions · First: ${datePart}${
        timePart ? ` (${timePart})` : ""
      }`;
    }
    return `${formatIntentionTypeLabel(
      first?.intentionType ?? "special_intention"
    )} · ${datePart}${timePart ? ` (${timePart})` : ""}`;
  };

  return (
    <PortalShell user={user} contentClassName="min-w-0 w-full flex-1 space-y-8">
      {/* Header Banner */}
      <section className="flex flex-col justify-between gap-5 rounded-2xl border border-border bg-card p-6 shadow-xs sm:flex-row sm:items-center sm:p-8">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold tracking-wider text-primary uppercase">
            {user.role === "admin"
              ? "Parish Admin Workspace"
              : "Parish Staff Workspace"}
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Magandang araw, {user.fullName}!
          </h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Review Parish Certificate and Mass Intention requests, verify
            uploaded identification documents, and assign parish claim dates.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Link
            href="/staff/requests"
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-xs transition-colors hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ClipboardList className="h-4 w-4" aria-hidden="true" />
            <span>Open Review Queue</span>
            {needsActionCount > 0 && (
              <span className="rounded-full bg-primary-foreground/20 px-2 py-0.5 text-xs font-bold text-primary-foreground">
                {needsActionCount}
              </span>
            )}
          </Link>

          <Link
            href="/staff/scanner"
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-border bg-background px-4 text-sm font-semibold text-foreground shadow-xs transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <ScanQrCode className="h-4 w-4 text-primary" aria-hidden="true" />
            <span>Open QR Scanner</span>
          </Link>

          <Link
            href="/staff/announcements"
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-border bg-background px-4 text-sm font-medium text-foreground shadow-xs transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Megaphone className="h-4 w-4 text-primary" aria-hidden="true" />
            <span>Announcements</span>
          </Link>
        </div>
      </section>

      {user.role === "admin" && (
        <section
          aria-labelledby="admin-tools-heading"
          className="rounded-2xl border border-border bg-card p-4 shadow-xs sm:px-5"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <ShieldCheck
                className="h-4 w-4 shrink-0 text-primary"
                aria-hidden="true"
              />
              <h2
                id="admin-tools-heading"
                className="text-xs font-semibold uppercase tracking-wider text-muted-foreground"
              >
                Administration Tools
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/staff/schedules"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-semibold text-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <CalendarCog
                  className="h-3.5 w-3.5 text-primary"
                  aria-hidden="true"
                />
                <span>Schedules & Settings</span>
              </Link>
              <Link
                href="/staff/reports"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-semibold text-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <BarChart3
                  className="h-3.5 w-3.5 text-primary"
                  aria-hidden="true"
                />
                <span>Monthly Reports</span>
              </Link>
              <Link
                href="/staff/users"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-semibold text-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <Users className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                <span>Staff & Users</span>
              </Link>
              <Link
                href="/staff/audit-logs"
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-semibold text-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <ShieldCheck
                  className="h-3.5 w-3.5 text-primary"
                  aria-hidden="true"
                />
                <span>Audit Logs</span>
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* Queue Metrics */}
      <section aria-labelledby="queue-metrics-heading" className="space-y-3">
        <h2 id="queue-metrics-heading" className="sr-only">
          Queue Summary Counts
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {metrics.map((metric) => {
            const Icon = metric.icon;
            return (
              <Link
                key={metric.label}
                href={metric.href}
                className="group flex flex-col justify-between rounded-2xl border border-border bg-card p-5 shadow-xs transition-colors hover:border-primary/40 hover:bg-accent/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-sm font-medium text-muted-foreground">
                    {metric.label}
                  </span>
                  <span
                    className={`inline-flex h-8 w-8 items-center justify-center rounded-lg ${metric.badgeClass}`}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                </div>
                <div className="mt-4 flex items-baseline justify-between gap-2">
                  <span className="text-3xl font-bold tracking-tight text-foreground">
                    {metric.count}
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-primary opacity-80 transition-opacity group-hover:opacity-100">
                    Filter <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-muted-foreground">
                  {metric.hint}
                </p>
              </Link>
            );
          })}
        </div>
      </section>

      <WalkInQueuePanel
        items={allRequests
          .filter(
            (r): r is DashboardRequestRow & {
              queue_number: string;
              queue_status: QueueStatus;
            } =>
              r.queue_date === todayIso &&
              Boolean(r.queue_number) &&
              Boolean(r.queue_status)
          )
          .sort((a, b) => (a.queue_seq ?? 0) - (b.queue_seq ?? 0))
          .map((r): StaffWalkInQueueItem => {
            const requester = resolveRequesterInfo(r, profileMap);
            return {
              id: r.id,
              referenceNo: r.reference_no,
              queueNumber: r.queue_number,
              queueStatus: r.queue_status,
              submissionChannel: r.submission_channel,
              serviceType: r.service_type,
              status: r.status,
              requesterName: requester.fullName,
              contactNumber: requester.contactNumber,
            };
          })}
        todayLabel={formatReadableDate(todayIso)}
      />

      {/* Main Content Split: Incoming Queue Preview + Scheduled Claims */}
      <div className="grid gap-6 lg:grid-cols-5">
        {/* Recent Incoming Requests */}
        <section
          aria-labelledby="incoming-queue-heading"
          className="space-y-4 lg:col-span-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
            <div>
              <h2
                id="incoming-queue-heading"
                className="text-lg font-semibold text-foreground"
              >
                Incoming Review Queue
              </h2>
              <p className="text-xs text-muted-foreground">
                Newest pending and under-review submissions ({needsActionCount}{" "}
                total needing action)
              </p>
            </div>
            <Link
              href="/staff/requests"
              className="inline-flex shrink-0 whitespace-nowrap items-center gap-1 text-sm font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
            >
              View Queue <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          {recentIncoming.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border bg-card p-10 text-center">
              <Inbox
                className="h-8 w-8 text-muted-foreground"
                aria-hidden="true"
              />
              <p className="mt-3 text-sm font-semibold text-foreground">
                All caught up!
              </p>
              <p className="mt-1 max-w-sm text-xs text-muted-foreground">
                There are no pending or under-review parishioner requests right
                now.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card shadow-xs">
              {recentIncoming.map((req) => {
                const requester = resolveRequesterInfo(req, profileMap);
                return (
                  <Link
                    key={req.id}
                    href={`/staff/requests/${req.id}`}
                    className="flex flex-col justify-between gap-3 p-4 transition-colors hover:bg-accent/40 sm:flex-row sm:items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-primary">
                          {req.reference_no}
                        </span>
                        {requester.isWalkIn && req.queue_number && (
                          <span className="inline-flex items-center rounded-md bg-secondary px-2 py-0.5 font-mono text-[11px] font-bold text-secondary-foreground">
                            Walk-In · {req.queue_number}
                          </span>
                        )}
                        <span
                          className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${REQUEST_STATUS_BADGE[req.status]}`}
                        >
                          {formatRequestStatus(req.status)}
                        </span>
                        <span className="text-xs font-medium text-foreground">
                          {formatServiceTypeLabel(req.service_type)}
                        </span>
                      </div>
                      <p className="truncate text-sm font-medium text-foreground">
                        {requester.fullName}{" "}
                        <span className="font-normal text-muted-foreground">
                          — {renderRequestSubtitle(req)}
                        </span>
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Submitted {formatManilaTimestamp(req.created_at)}
                      </p>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-primary">
                      Inspect{" "}
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </Link>
                );
              })}
            </div>
          )}
        </section>

        {/* Today's & Upcoming Scheduled Claims */}
        <section
          aria-labelledby="scheduled-claims-heading"
          className="space-y-4 lg:col-span-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
            <div>
              <h2
                id="scheduled-claims-heading"
                className="text-lg font-semibold text-foreground"
              >
                Scheduled Parish Claims
              </h2>
              <p className="text-xs text-muted-foreground">
                Today ({formatReadableDate(todayIso)}) & upcoming approved claims
              </p>
            </div>
            <Link
              href="/staff/requests?status=approved"
              className="inline-flex shrink-0 whitespace-nowrap items-center gap-1 text-xs font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
            >
              All Approved
            </Link>
          </div>

          <div className="space-y-4">
            {/* Today's Claims */}
            <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-border">
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-foreground">
                  <CalendarCheck
                    className="h-4 w-4 text-primary"
                    aria-hidden="true"
                  />
                  Today&apos;s Claims
                </span>
                <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-semibold text-secondary-foreground">
                  {todaysClaims.length}
                </span>
              </div>

              {todaysClaims.length === 0 ? (
                <p className="pt-3 text-xs text-muted-foreground">
                  No requests scheduled for claiming today.
                </p>
              ) : (
                <ul className="mt-3 space-y-2.5">
                  {todaysClaims.map((req) => {
                    const requester = resolveRequesterInfo(req, profileMap);
                    return (
                      <li key={req.id}>
                        <Link
                          href={`/staff/requests/${req.id}`}
                          className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background/60 p-2.5 text-xs transition-colors hover:border-primary/40 hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <div className="min-w-0">
                            <p className="font-mono font-semibold text-primary">
                              {req.reference_no}
                            </p>
                            <p className="truncate font-medium text-foreground">
                              {requester.fullName}
                            </p>
                            <p className="truncate text-muted-foreground">
                              {formatServiceTypeLabel(req.service_type)}
                            </p>
                          </div>
                          <ArrowRight
                            className="h-3.5 w-3.5 shrink-0 text-muted-foreground"
                            aria-hidden="true"
                          />
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* Upcoming Claims */}
            <div className="rounded-2xl border border-border bg-card p-4 shadow-xs">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-border">
                <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-foreground">
                  <CalendarClock
                    className="h-4 w-4 text-primary"
                    aria-hidden="true"
                  />
                  Upcoming Claims
                </span>
                <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-muted-foreground">
                  {upcomingClaims.length}
                </span>
              </div>

              {upcomingClaims.length === 0 ? (
                <p className="pt-3 text-xs text-muted-foreground">
                  No upcoming claim dates scheduled yet.
                </p>
              ) : (
                <ul className="mt-3 space-y-2.5">
                  {upcomingClaims.map((req) => {
                    const requester = resolveRequesterInfo(req, profileMap);
                    return (
                      <li key={req.id}>
                        <Link
                          href={`/staff/requests/${req.id}`}
                          className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background/60 p-2.5 text-xs transition-colors hover:border-primary/40 hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-foreground">
                              {req.claim_date
                                ? formatReadableDate(req.claim_date)
                                : "TBD"}
                            </p>
                            <p className="truncate text-muted-foreground">
                              {req.reference_no} ·{" "}
                              {requester.fullName}
                            </p>
                          </div>
                          <span className="shrink-0 rounded-md bg-success/15 px-2 py-0.5 text-[11px] font-semibold text-success">
                            {isCertificateServiceType(req.service_type)
                              ? "Certificate"
                              : "Mass"}
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </section>
      </div>

      {/* Admin Audit Quick Card */}
      {user.role === "admin" && (
        <section className="flex flex-col justify-between gap-4 rounded-2xl border border-border bg-card p-5 shadow-xs sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-secondary-foreground">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                Administrator Audit Trail
              </h2>
              <p className="text-xs text-muted-foreground">
                Inspect immutable status transitions, approval dates, and staff
                remarks recorded across all parish service requests.
              </p>
            </div>
          </div>
          <Link
            href="/staff/audit-logs"
            className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-border bg-background px-3.5 text-xs font-semibold text-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Open Audit Logs
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </section>
      )}
    </PortalShell>
  );
}
