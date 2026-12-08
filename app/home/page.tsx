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
import { ExpandableAnnouncementBody } from "@/components/announcements/expandable-announcement-body";
import { getCurrentHeaderUser } from "@/lib/supabase/auth-user";
import { createClient } from "@/lib/supabase/server";
import { PARISH_INFO } from "@/lib/constants/parish";
import { getAnnouncementImagePublicUrl } from "@/lib/utils/announcements";
import { formatServiceTypeLabel } from "@/lib/utils/requests-display";
import { formatReadableDate } from "@/lib/utils/scheduling";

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
          <div className="flex items-start gap-3 rounded-lg border border-success/40 bg-success/10 p-4 text-sm text-foreground">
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
        <section className="flex flex-col gap-4 border-b border-border pb-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
              Magandang araw, {user.fullName}!
            </h1>
            <p className="text-sm text-muted-foreground sm:text-base">
              Track your active parish requests or submit a new Parish Certificate or Mass Intention.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/services"
              className="pk-press inline-flex min-h-11 items-center gap-2 rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <FilePlus2 className="h-4 w-4" aria-hidden="true" />
              <span>Request a Service</span>
            </Link>
            <Link
              href="/ticket"
              className="pk-press inline-flex min-h-11 items-center gap-2 rounded-md border border-border bg-card px-4 py-2.5 text-sm font-semibold text-foreground hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <Ticket className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>My Tickets</span>
            </Link>
          </div>
        </section>

        {/* Active Requests / Ticket Card */}
        <section aria-labelledby="active-requests-heading" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <h2 id="active-requests-heading" className="font-display text-xl font-bold tracking-tight">
              Active Service Requests (<span className="tabular-nums">{activeRequests.length}</span>)
            </h2>
            <Link
              href="/ticket"
              className="group inline-flex shrink-0 whitespace-nowrap items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              <span>View Details &amp; History</span>
              <ArrowRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true" />
            </Link>
          </div>

          {activeRequests.length > 0 ? (
            <div className="grid gap-4 md:grid-cols-2">
              {activeRequests.map((req) => {
                const accentBorder =
                  req.status === "approved" && ticketCodeByRequestId.has(req.id)
                    ? "border-l-4 border-l-success"
                    : req.status === "returned"
                      ? "border-l-4 border-l-warning"
                      : "";
                return (
                  <Link
                    key={req.id}
                    href={`/ticket#request-${req.id}`}
                    className={`pk-card-interactive block space-y-3 rounded-lg border border-border bg-card p-5 hover:border-primary/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${accentBorder}`}
                  >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-primary">
                      {req.reference_no}
                    </span>
                    <span
                      className={`rounded-md px-2.5 py-0.5 text-xs font-semibold ${
                        STATUS_BADGE[req.status] ?? "bg-muted text-foreground"
                      }`}
                    >
                      {formatStatus(req.status)}
                    </span>
                  </div>
                  <h3 className="font-display text-lg font-bold text-card-foreground">
                    {formatServiceTypeLabel(req.service_type)}
                  </h3>
                  {req.status === "approved" && ticketCodeByRequestId.has(req.id) && (
                    <div className="inline-flex items-center gap-1.5 rounded-md bg-success/15 px-2.5 py-1 font-mono text-xs font-semibold text-success">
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
                        ? `Claim Date: ${formatReadableDate(req.claim_date)}`
                        : `Submitted ${new Date(req.created_at).toLocaleDateString("en-PH", {
                            timeZone: "Asia/Manila",
                            month: "short",
                            day: "numeric",
                            year: "numeric",
                          })}`}
                    </span>
                  </div>
                  </Link>
                );
              })}
            </div>
          ) : (
            <div className="rounded-lg border border-dashed border-border bg-card p-8 text-center space-y-3">
              <Ticket className="mx-auto h-8 w-8 text-muted-foreground" aria-hidden="true" />
              <div className="space-y-1">
                <h3 className="text-base font-semibold">No active requests yet</h3>
                <p className="text-sm text-muted-foreground">
                  Need a Parish Certificate or want to offer Mass Intentions? Submit a request online in minutes.
                </p>
              </div>
              <Link
                href="/services"
                className="pk-press inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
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
              <h2 id="home-announcements-heading" className="font-display text-xl font-bold tracking-tight">
                Latest Parish Announcements
              </h2>
            </div>
            <Link
              href="/announcements?from=dashboard"
              className="group inline-flex shrink-0 whitespace-nowrap items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              <span>View All</span>
              <ArrowRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true" />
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
                    className="space-y-2.5 rounded-lg border border-border bg-card p-5"
                  >
                    {imageUrl && (
                      <AnnouncementCoverImage
                        src={imageUrl}
                        alt={item.image_alt ?? item.title}
                        compact
                      />
                    )}
                    <h3 className="font-display text-base font-bold text-card-foreground">
                      {item.title}
                    </h3>
                    <ExpandableAnnouncementBody
                      body={item.body}
                      clampLines={3}
                      className="text-sm leading-relaxed text-muted-foreground"
                    />
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="rounded-lg border border-border bg-card p-5 text-sm text-muted-foreground">
              No announcements at this time.
            </div>
          )}
      </section>
    </PortalShell>
  );
}
