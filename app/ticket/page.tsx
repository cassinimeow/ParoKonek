import { Suspense } from "react";
import { redirect } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, Clock, Ticket, FilePlus2, QrCode } from "lucide-react";
import { PublicHeader } from "@/components/public-header";
import { ParishionerNav } from "@/components/parishioner-nav";
import {
  CancelPendingButton,
  ResubmitDocumentForm,
} from "@/components/ticket/request-actions";
import { getCurrentHeaderUser } from "@/lib/supabase/auth-user";
import { createClient } from "@/lib/supabase/server";

const ACTIVE_STATUSES = ["pending", "under_review", "returned", "approved"];

const STATUS_BADGE: Record<string, string> = {
  pending: "bg-secondary text-secondary-foreground",
  under_review: "bg-info/15 text-info",
  returned: "bg-warning/15 text-warning",
  approved: "bg-success/15 text-success",
  completed: "bg-success/15 text-success",
  declined: "bg-destructive/15 text-destructive",
  expired: "bg-muted text-muted-foreground",
  cancelled: "bg-muted text-muted-foreground",
};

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

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <Suspense fallback={<div className="h-16 border-b border-border bg-card/90" />}>
        <PublicHeader user={user} />
      </Suspense>
      <ParishionerNav />

      <main className="mx-auto w-full max-w-5xl flex-1 space-y-8 px-4 py-8 sm:px-6 sm:py-10">
        {params.submitted === "1" && (
          <div className="flex items-start gap-3 rounded-xl border border-success/40 bg-success/10 p-4 text-sm">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success" aria-hidden="true" />
            <div>
              <p className="font-semibold">Request Submitted Successfully!</p>
              <p className="text-xs text-muted-foreground">
                Parish staff will review your request. You can track its live status below.
              </p>
            </div>
          </div>
        )}

        <section className="space-y-4">
          <div className="flex items-center justify-between">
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
              {activeRequests.map((req) => (
                <article
                  key={req.id}
                  className="rounded-xl border border-border bg-card p-6 shadow-xs space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-0.5">
                      <span className="font-mono text-xs font-bold text-primary">
                        {req.reference_no}
                      </span>
                      <h2 className="text-lg font-bold">
                        {req.service_type === "baptismal_cert"
                          ? "Baptismal Certificate Request"
                          : "Mass Intention"}
                      </h2>
                    </div>
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-semibold ${
                        STATUS_BADGE[req.status] ?? "bg-muted text-foreground"
                      }`}
                    >
                      {formatStatus(req.status)}
                    </span>
                  </div>

                  {/* Status Timeline */}
                  <div className="grid grid-cols-4 gap-2 pt-1 text-center text-xs">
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
                    <div className="rounded-lg border border-border bg-muted/50 p-3.5 text-xs">
                      <span className="font-semibold text-foreground">
                        Staff Remarks:{" "}
                      </span>
                      <span className="text-muted-foreground">
                        {req.staff_remarks}
                      </span>
                    </div>
                  )}

                  {req.status === "approved" && (
                    <div className="flex items-center gap-3 rounded-lg border border-success/40 bg-success/10 p-4 text-xs">
                      <QrCode className="h-5 w-5 shrink-0 text-success" aria-hidden="true" />
                      <div>
                        <p className="font-semibold text-foreground">
                          Approved · Claim Date: {req.claim_date}
                        </p>
                        <p className="text-muted-foreground">
                          QR ticket display and scanning will be activated in Phase 5.
                        </p>
                      </div>
                    </div>
                  )}

                  {req.status === "returned" && (
                    <ResubmitDocumentForm requestId={req.id} />
                  )}

                  {req.status === "pending" && (
                    <CancelPendingButton requestId={req.id} />
                  )}
                </article>
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-border bg-card p-8 text-center space-y-2">
              <Ticket className="mx-auto h-8 w-8 text-muted-foreground" aria-hidden="true" />
              <h2 className="text-base font-semibold">No active requests</h2>
              <p className="text-sm text-muted-foreground">
                Submit a Baptismal Certificate request or Mass Intention from the Services page.
              </p>
            </div>
          )}
        </section>

        {/* Request History */}
        <section className="space-y-3">
          <h2 className="text-lg font-bold tracking-tight">Request History</h2>
          {historyRequests.length > 0 ? (
            <div className="space-y-3">
              {historyRequests.map((req) => (
                <div
                  key={req.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4 text-sm"
                >
                  <div>
                    <span className="font-mono text-xs font-bold text-primary">
                      {req.reference_no}
                    </span>
                    <p className="font-semibold">
                      {req.service_type === "baptismal_cert"
                        ? "Baptismal Certificate Request"
                        : "Mass Intention"}
                    </p>
                    <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      <span>{new Date(req.created_at).toLocaleDateString("en-PH")}</span>
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      STATUS_BADGE[req.status] ?? "bg-muted text-foreground"
                    }`}
                  >
                    {formatStatus(req.status)}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground">
              No past or archived requests yet.
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

