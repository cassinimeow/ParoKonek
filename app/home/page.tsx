import { redirect } from "next/navigation";
import Link from "next/link";
import {
  CheckCircle2,
  FilePlus2,
  Ticket,
  Megaphone,
  ArrowRight,
  Clock,
  QrCode,
} from "lucide-react";
import { PortalShell } from "@/components/portal/portal-shell";
import { AnnouncementCoverImage } from "@/components/announcements/announcement-cover-image";
import { getCurrentHeaderUser } from "@/lib/supabase/auth-user";
import { createClient } from "@/lib/supabase/server";
import { PARISH_INFO } from "@/lib/constants/parish";
import { getAnnouncementImagePublicUrl } from "@/lib/utils/announcements";
import { formatServiceTypeLabel } from "@/lib/utils/requests-display";

export const dynamic = "force-dynamic";

const STATUS_BADGE: Record<string, string> = {
  pending: "bg-secondary text-secondary-foreground",
  under_review: "bg-info/15 text-info",
  returned: "bg-warning/15 text-warning",
  approved: "bg-success/15 text-success",
};

function formatStatus(status: string): string {
  return status.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export default async function ParishionerHomePage({
  searchParams,
}: {
  searchParams: Promise<{ verified?: string }>;
}): Promise<React.ReactElement> {
  const [user, params] = await Promise.all([
    getCurrentHeaderUser(),
    searchParams,
  ]);

  if (!user) {
    redirect("/?auth=login&next=/home");
  }

  const supabase = await createClient();

  const [activeRes, annRes] = await Promise.all([
    supabase
      ? supabase
          .from("service_requests")
          .select("id, reference_no, service_type, status, claim_date, created_at")
          .eq("user_id", user.id)
          .in("status", ["pending", "under_review", "returned", "approved"])
          .is("archived_at", null)
          .order("created_at", { ascending: false })
      : Promise.resolve({ data: [] }),
    supabase
      ? supabase
          .from("announcements")
          .select("id, title, body, image_path, image_alt, published_at")
          .eq("is_published", true)
          .is("archived_at", null)
          .order("published_at", { ascending: false })
          .limit(3)
      : Promise.resolve({ data: [] }),
  ]);

  const activeRequests = activeRes.data ?? [];
  const announcements = annRes.data ?? [];

  const approvedRequestIds = activeRequests
    .filter((r) => r.status === "approved")
    .map((r) => r.id);

  const ticketCodeByRequestId = new Map<string, string>();
  if (supabase && approvedRequestIds.length > 0) {
    const { data: ticketRows } = await supabase
      .from("tickets")
      .select("request_id, ticket_code")
      .eq("status", "active")
      .in("request_id", approvedRequestIds);

    for (const row of ticketRows ?? []) {
      ticketCodeByRequestId.set(row.request_id, row.ticket_code);
    }
  }

  return (
    <PortalShell user={user} contentClassName="min-w-0 flex-1 space-y-8">
      {params.verified === "1" && (
          <div className="flex items-start gap-3 rounded-xl border border-success/40 bg-success/10 p-4 text-sm text-foreground">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success" aria-hidden="true" />
            <div>
              <p className="font-semibold">Email Verified Successfully!</p>
              <p className="text-xs text-muted-foreground">
                Your {PARISH_INFO.systemName} account is now verified and active.
              </p>
            </div>
          </div>
        )}

        {/* Greeting & Quick Actions */}
        <section className="rounded-xl border border-border bg-card p-6 shadow-xs flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">
              Parishioner Dashboard
            </p>
            <h1 className="text-2xl font-bold tracking-tight">
              Magandang araw, {user.fullName}!
            </h1>
            <p className="text-sm text-muted-foreground">
              Track your active parish requests or submit a new Parish Certificate or Mass Intention.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/services"
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-xs transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <FilePlus2 className="h-4 w-4" aria-hidden="true" />
              <span>Request a Service</span>
            </Link>
            <Link
              href="/ticket"
              className="inline-flex items-center gap-2 rounded-lg border border-border bg-background px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <Ticket className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>My Tickets</span>
            </Link>
          </div>
        </section>

        {/* Active Requests / Ticket Card */}
        <section aria-labelledby="active-requests-heading" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <h2 id="active-requests-heading" className="text-lg font-bold tracking-tight">
              Active Service Requests ({activeRequests.length})
            </h2>
            <Link
              href="/ticket"
              className="inline-flex shrink-0 whitespace-nowrap items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              <span>View Details &amp; History</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          {activeRequests.length > 0 ? (
            <div className="grid gap-4 md:grid-cols-2">
              {activeRequests.map((req) => (
                <Link
                  key={req.id}
                  href="/ticket"
                  className="rounded-xl border border-border bg-card p-5 shadow-xs transition-colors hover:border-primary/50 space-y-3 block"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-primary">
                      {req.reference_no}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        STATUS_BADGE[req.status] ?? "bg-muted text-foreground"
                      }`}
                    >
                      {formatStatus(req.status)}
                    </span>
                  </div>
                  <h3 className="font-bold text-card-foreground">
                    {formatServiceTypeLabel(req.service_type)}
                  </h3>
                  {req.status === "approved" && ticketCodeByRequestId.has(req.id) && (
                    <div className="inline-flex items-center gap-1.5 rounded-md bg-success/15 px-2.5 py-1 text-xs font-semibold text-success">
                      <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        QR Ticket Ready: {ticketCodeByRequestId.get(req.id)}
                      </span>
                    </div>
                  )}
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>
                      {req.claim_date
                        ? `Claim Date: ${req.claim_date}`
                        : `Submitted ${new Date(req.created_at).toLocaleDateString("en-PH", {
                            timeZone: "Asia/Manila",
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          })}`}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-border bg-card p-8 text-center space-y-3">
              <Ticket className="mx-auto h-8 w-8 text-muted-foreground" aria-hidden="true" />
              <div className="space-y-1">
                <h3 className="text-base font-semibold">No active requests yet</h3>
                <p className="text-sm text-muted-foreground">
                  Need a Parish Certificate or want to offer Mass Intentions? Submit a request online in minutes.
                </p>
              </div>
              <Link
                href="/services"
                className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"
              >
                <FilePlus2 className="h-4 w-4" aria-hidden="true" />
                <span>Browse Parish Services</span>
              </Link>
            </div>
          )}
        </section>

        {/* Latest Announcements */}
        <section aria-labelledby="home-announcements-heading" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <div className="flex items-center gap-2">
              <Megaphone className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
              <h2 id="home-announcements-heading" className="text-lg font-bold tracking-tight">
                Latest Parish Announcements
              </h2>
            </div>
            <Link
              href="/announcements?from=dashboard"
              className="shrink-0 whitespace-nowrap text-xs font-semibold text-primary hover:underline"
            >
              View All
            </Link>
          </div>

          {announcements.length > 0 ? (
            <div
              className={`grid gap-4 ${
                announcements.length === 1
                  ? ""
                  : announcements.length === 2
                    ? "md:grid-cols-2"
                    : "md:grid-cols-3"
              }`}
            >
              {announcements.map((item) => {
                const imageUrl = getAnnouncementImagePublicUrl(item.image_path);
                return (
                  <article
                    key={item.id}
                    className="rounded-xl border border-border bg-card p-4 shadow-xs space-y-2.5"
                  >
                    {imageUrl && (
                      <AnnouncementCoverImage
                        src={imageUrl}
                        alt={item.image_alt ?? item.title}
                        compact
                      />
                    )}
                    <h3 className="text-sm font-bold text-card-foreground">
                      {item.title}
                    </h3>
                    <p className="line-clamp-3 text-xs leading-relaxed text-muted-foreground">
                      {item.body}
                    </p>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground">
              No announcements at this time.
            </div>
          )}
      </section>
    </PortalShell>
  );
}
