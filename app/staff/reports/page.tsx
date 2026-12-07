import * as React from "react";
import { AlertCircle, BarChart3 } from "lucide-react";
import { PortalShell } from "@/components/portal/portal-shell";
import { AdminRequiredNotice } from "@/components/staff/admin-required-notice";
import { ReportsDashboard } from "@/components/staff/reports-dashboard";
import { createClient } from "@/lib/supabase/server";
import { requireStaffPageUser } from "@/lib/supabase/staff-queries";
import { getManilaCurrentMonthKey } from "@/lib/utils/reports";
import { isAdminRole } from "@/lib/utils/roles";

export const dynamic = "force-dynamic";

export default async function StaffReportsPage(): Promise<React.ReactElement> {
  const user = await requireStaffPageUser("/staff/reports");

  if (!isAdminRole(user.role)) {
    return (
      <PortalShell user={user} contentClassName="min-w-0 w-full flex-1 space-y-6">
        <AdminRequiredNotice
          areaName="Monthly Parish Reports"
          description="Monthly service summaries, stipend totals, and CSV exports contain parish-wide records and are restricted to Parish Administrators."
        />
      </PortalShell>
    );
  }

  const supabase = await createClient();
  if (!supabase) {
    return (
      <PortalShell user={user} contentClassName="min-w-0 w-full flex-1 space-y-6">
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-6 text-sm text-destructive">
          <AlertCircle className="mr-2 inline h-4 w-4" aria-hidden="true" />
          Database connection is not configured.
        </div>
      </PortalShell>
    );
  }

  const [requestsRes, ticketsRes] = await Promise.all([
    supabase
      .from("service_requests")
      .select(
        "id, reference_no, user_id, submission_channel, walk_in_full_name, walk_in_email, counter_amount_received, counter_completed_at, service_type, status, mass_date, claim_date, reviewed_at, form_payload, created_at"
      )
      .is("archived_at", null)
      .order("created_at", { ascending: false })
      .limit(2000),
    supabase
      .from("tickets")
      .select(
        "request_id, ticket_code, status, valid_until, amount_received, scanned_at"
      ),
  ]);

  const initialMonth = getManilaCurrentMonthKey();

  return (
    <PortalShell user={user} contentClassName="min-w-0 w-full flex-1 space-y-6">
      <div className="rounded-lg border border-border bg-card p-6 print:hidden">
        <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-primary">
          <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
          Administration
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground">
          Monthly Parish Reports
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Track Baptismal Certificate and Mass Intention volume, completion
          rates, claim-desk stipend records, and export sanitized CSV summaries.
        </p>
      </div>

      {requestsRes.error || ticketsRes.error ? (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-6 text-sm text-destructive">
          <AlertCircle className="mr-2 inline h-4 w-4" aria-hidden="true" />
          Could not load report records right now. Please refresh and try again.
        </div>
      ) : (
        <ReportsDashboard
          requests={requestsRes.data ?? []}
          tickets={ticketsRes.data ?? []}
          initialMonth={initialMonth}
        />
      )}
    </PortalShell>
  );
}
