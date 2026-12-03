import { Suspense } from "react";
import Link from "next/link";
import {
  CalendarDays,
  FileCheck2,
  QrCode,
  Megaphone,
  ArrowRight,
  CheckCircle2,
  Upload,
} from "lucide-react";
import { PublicHeader } from "@/components/public-header";
import { SiteFooter } from "@/components/site-footer";
import { OpenAuthButton } from "@/components/auth/open-auth-button";
import { AnnouncementCoverImage } from "@/components/announcements/announcement-cover-image";
import {
  OTHER_PARISH_SERVICES,
  PARISH_INFO,
  SERVICES_OVERVIEW,
} from "@/lib/constants/parish";
import { createClient } from "@/lib/supabase/server";
import { getCurrentHeaderUser } from "@/lib/supabase/auth-user";
import { getAnnouncementImagePublicUrl } from "@/lib/utils/announcements";

export const dynamic = "force-dynamic";

interface PublishedAnnouncement {
  id: string;
  title: string;
  body: string;
  imageUrl: string | null;
  imageAlt: string | null;
  published_at: string | null;
  created_at: string;
}

async function fetchLatestAnnouncements(): Promise<{
  announcements: PublishedAnnouncement[];
  errorMessage: string | null;
}> {
  const supabase = await createClient();
  if (!supabase) {
    return {
      announcements: [],
      errorMessage: null,
    };
  }

  const { data, error } = await supabase
    .from("announcements")
    .select("id, title, body, image_path, image_alt, published_at, created_at")
    .eq("is_published", true)
    .is("archived_at", null)
    .order("published_at", { ascending: false })
    .limit(4);

  return {
    announcements: (data ?? []).map((row) => ({
      id: row.id,
      title: row.title,
      body: row.body,
      imageUrl: getAnnouncementImagePublicUrl(row.image_path),
      imageAlt: row.image_alt,
      published_at: row.published_at,
      created_at: row.created_at,
    })),
    errorMessage: error?.message ?? null,
  };
}

function formatAnnouncementDate(iso: string | null, fallback: string): string {
  const raw = iso ?? fallback;
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-PH", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

export default async function LandingPage(): Promise<React.ReactElement> {
  const [user, { announcements, errorMessage }] = await Promise.all([
    getCurrentHeaderUser(),
    fetchLatestAnnouncements(),
  ]);

  const portalHref =
    user?.role === "staff" || user?.role === "admin" ? "/staff" : "/home";

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <Suspense
        fallback={
          <div className="h-16 border-b border-border bg-card/90" />
        }
      >
        <PublicHeader user={user} />
      </Suspense>

      <main className="mx-auto w-full max-w-6xl flex-1 space-y-12 px-4 py-8 sm:px-6 sm:py-12">
        {/* Hero Welcome Section */}
        <section className="rounded-2xl border border-border bg-card p-6 shadow-xs sm:p-10">
          <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
            <div className="space-y-4 lg:col-span-7">
              <span className="inline-flex items-center gap-2 rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-secondary-foreground">
                <span>{PARISH_INFO.greeting}</span>
              </span>

              <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
                Online Parish Service Requests &amp; QR Code Ticket Claiming
              </h1>

              <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
                Welcome to <strong>{PARISH_INFO.systemName}</strong>, the
                official online service portal of{" "}
                <strong>{PARISH_INFO.name}</strong>. Request{" "}
                <strong>Parish Certificates</strong> (Baptismal, 1st Communion,
                Confirmation, Good Moral, Permission, or No Record) or submit{" "}
                <strong>Mass Intentions</strong> online, upload your
                requirements before visiting, and claim at the parish office
                using a single-use QR ticket.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                {user ? (
                  <Link
                    href={portalHref}
                    className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-xs transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    <span>Go to My Portal</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                ) : (
                  <>
                    <OpenAuthButton
                      tab="signup"
                      className="inline-flex items-center gap-2 rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground shadow-xs transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    >
                      <span>Create Account to Request</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </OpenAuthButton>
                    <OpenAuthButton
                      tab="login"
                      className="inline-flex items-center gap-2 rounded-lg border border-border bg-background px-5 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    >
                      <span>Log In</span>
                    </OpenAuthButton>
                  </>
                )}

                <Link
                  href="/announcements"
                  className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2.5 text-sm font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <Megaphone className="h-4 w-4" aria-hidden="true" />
                  <span>Read Parish Announcements</span>
                </Link>
              </div>
            </div>

            {/* 3-Step Claiming Process Summary */}
            <div className="rounded-xl border border-border bg-muted/50 p-5 space-y-4 lg:col-span-5">
              <h2 className="text-xs font-bold uppercase tracking-wider text-primary">
                How ParoKonek Works (One Office Visit)
              </h2>

              <ol className="space-y-3.5 text-sm">
                <li className="flex items-start gap-3">
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary text-xs font-bold text-primary-foreground">
                    1
                  </div>
                  <div>
                    <p className="font-semibold text-foreground">
                      Submit Form &amp; Upload Documents Online
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Fill out your Baptismal Certificate or Mass Intention
                      request and attach your valid ID ahead of time.
                    </p>
                  </div>
                </li>

                <li className="flex items-start gap-3">
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gold text-xs font-bold text-gold-foreground">
                    2
                  </div>
                  <div>
                    <p className="font-semibold text-foreground">
                      Staff Reviews &amp; Issues Your QR Ticket
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Parish staff verify your documents online and assign your
                      scheduled claim date and single-use QR ticket.
                    </p>
                  </div>
                </li>

                <li className="flex items-start gap-3">
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-success text-xs font-bold text-success-foreground">
                    3
                  </div>
                  <div>
                    <p className="font-semibold text-foreground">
                      Present QR Ticket &amp; Claim at the Office
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Visit the parish office on your scheduled date, present
                      your QR ticket and ID, and settle fees at the counter.
                    </p>
                  </div>
                </li>
              </ol>
            </div>
          </div>
        </section>

        {/* Parish Services Overview */}
        <section aria-labelledby="services-heading" className="space-y-4">
          <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h2
                id="services-heading"
                className="text-xl font-bold tracking-tight sm:text-2xl"
              >
                Available Parish Services
              </h2>
              <p className="text-sm text-muted-foreground">
                Review the requirements below before submitting your online
                request
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <Upload className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              Accepted uploads: JPG, PNG, PDF (max 5 MB)
            </span>
          </div>

          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {SERVICES_OVERVIEW.map((service) => (
              <article
                key={service.serviceType}
                className="flex flex-col justify-between rounded-xl border border-border bg-card p-6 shadow-xs"
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-md bg-secondary px-2.5 py-1 text-xs font-semibold text-secondary-foreground">
                      {service.category === "certificate" ? (
                        <FileCheck2
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                      ) : (
                        <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {service.category === "certificate"
                        ? "Certificate Request"
                        : "Service Request"}
                    </span>
                    <span className="text-xs font-medium text-muted-foreground">
                      {service.turnaround}
                    </span>
                  </div>

                  <h3 className="text-lg font-bold text-card-foreground">
                    {service.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {service.summary}
                  </p>

                  <div className="pt-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Requirements to Prepare
                    </p>
                    <ul className="mt-2 space-y-1.5 text-sm text-card-foreground">
                      {service.requirements.map((req) => (
                        <li key={req} className="flex items-start gap-2">
                          <CheckCircle2
                            className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                            aria-hidden="true"
                          />
                          <span>{req}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="mt-6 border-t border-border pt-4">
                  {user ? (
                    <Link
                      href={
                        user.role === "staff" || user.role === "admin"
                          ? portalHref
                          : service.href
                      }
                      className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    >
                      <span>Proceed to Request Form</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                  ) : (
                    <OpenAuthButton
                      tab="login"
                      className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    >
                      <span>Sign in to request {service.shortLabel}</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </OpenAuthButton>
                  )}
                </div>
              </article>
            ))}
          </div>

          <div className="rounded-xl border border-border bg-muted/40 p-4 sm:p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <p className="text-xs font-bold uppercase tracking-wider text-primary">
                  Other Parish Certificates Also Available Online
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  {OTHER_PARISH_SERVICES.map((item) => (
                    <span
                      key={item.serviceType}
                      className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-foreground"
                    >
                      <FileCheck2
                        className="h-3 w-3 text-primary"
                        aria-hidden="true"
                      />
                      {item.title}
                    </span>
                  ))}
                </div>
              </div>
              {user && user.role === "parishioner" ? (
                <Link
                  href="/services"
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-border bg-card px-3.5 py-2 text-xs font-semibold text-primary transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <span>Browse All 7 Services</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              ) : !user ? (
                <OpenAuthButton
                  tab="login"
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-border bg-card px-3.5 py-2 text-xs font-semibold text-primary transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <span>Sign in to View All</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </OpenAuthButton>
              ) : null}
            </div>
          </div>
        </section>

        {/* Latest Public Parish Announcements */}
        <section aria-labelledby="announcements-heading" className="space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <Megaphone
                className="h-5 w-5 text-primary"
                aria-hidden="true"
              />
              <div>
                <h2
                  id="announcements-heading"
                  className="text-xl font-bold tracking-tight sm:text-2xl"
                >
                  Latest Parish Announcements
                </h2>
                <p className="text-xs text-muted-foreground">
                  Public updates from {PARISH_INFO.name} — no account needed to
                  read
                </p>
              </div>
            </div>

            <Link
              href="/announcements"
              className="inline-flex items-center gap-1.5 self-start rounded-lg border border-border bg-card px-3.5 py-2 text-xs font-semibold text-foreground shadow-xs transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:self-auto"
            >
              <span>View All Announcements</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          {errorMessage ? (
            <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-5 text-sm text-foreground">
              Unable to load parish announcements right now ({errorMessage}).
            </div>
          ) : announcements.length > 0 ? (
            <div className="grid gap-4 md:grid-cols-2">
              {announcements.map((item) => (
                <article
                  key={item.id}
                  className="flex flex-col justify-between rounded-xl border border-border bg-card p-5 shadow-xs space-y-3"
                >
                  <div className="space-y-3">
                    {item.imageUrl && (
                      <AnnouncementCoverImage
                        src={item.imageUrl}
                        alt={item.imageAlt ?? item.title}
                        compact
                      />
                    )}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-md bg-secondary px-2 py-0.5 text-xs font-semibold text-secondary-foreground">
                          Parish Notice
                        </span>
                        <time
                          dateTime={item.published_at ?? item.created_at}
                          className="text-xs text-muted-foreground"
                        >
                          {formatAnnouncementDate(
                            item.published_at,
                            item.created_at
                          )}
                        </time>
                      </div>
                      <h3 className="text-base font-bold text-card-foreground">
                        {item.title}
                      </h3>
                      <p className="text-sm leading-relaxed text-muted-foreground">
                        {item.body}
                      </p>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">
              No parish announcements have been published yet.
            </div>
          )}
        </section>

        {/* Schedules & Contact Quick Link */}
        <section className="rounded-xl border border-border bg-card p-6 shadow-xs flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-secondary text-secondary-foreground">
              <CalendarDays className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-bold text-card-foreground">
                Mass Schedules, Office Hours &amp; Parish Contact
              </h2>
              <p className="text-sm text-muted-foreground">
                View our daily Tagalog/English mass times, office hours (9:00 AM – 6:00 PM), and contact numbers.
              </p>
            </div>
          </div>

          <Link
            href="/schedules"
            className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-border bg-background px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <span>View Schedules &amp; Contact</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </section>
      </main>

      {/* Footer */}
      <SiteFooter />
    </div>
  );
}
