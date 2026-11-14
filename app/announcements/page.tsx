import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Megaphone, AlertCircle } from "lucide-react";
import { PublicHeader } from "@/components/public-header";
import { PortalShell } from "@/components/portal/portal-shell";
import {
  AnnouncementsFeed,
  type AnnouncementItem,
} from "@/components/announcements/announcements-feed";
import { PARISH_INFO } from "@/lib/constants/parish";
import { createClient } from "@/lib/supabase/server";
import { getCurrentHeaderUser } from "@/lib/supabase/auth-user";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: `Parish Announcements — ${PARISH_INFO.systemName}`,
  description: `Official public announcements and schedule updates from ${PARISH_INFO.name}.`,
};

async function fetchPublishedAnnouncements(): Promise<{
  items: AnnouncementItem[];
  errorMessage: string | null;
}> {
  const supabase = await createClient();
  if (!supabase) {
    return {
      items: [],
      errorMessage: "Database connection is not configured.",
    };
  }

  const { data, error } = await supabase
    .from("announcements")
    .select("id, title, body, published_at, created_at")
    .eq("is_published", true)
    .is("archived_at", null)
    .order("published_at", { ascending: false });

  return {
    items: data ?? [],
    errorMessage: error?.message ?? null,
  };
}

export default async function AnnouncementsPage({
  searchParams,
}: {
  searchParams: Promise<{ from?: string }>;
}): Promise<React.ReactElement> {
  const [user, { items, errorMessage }, params] = await Promise.all([
    getCurrentHeaderUser(),
    fetchPublishedAnnouncements(),
    searchParams,
  ]);

  const fromDashboard = Boolean(user && params.from === "dashboard");
  const backHref = fromDashboard
    ? user?.role === "staff" || user?.role === "admin"
      ? "/staff"
      : "/home"
    : "/";
  const backLabel = fromDashboard ? "Back to Dashboard" : "Back to Home";

  const pageContent = (
    <>
      <div className="space-y-3">
        <Link
          href={backHref}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{backLabel}</span>
        </Link>

        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Megaphone className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Public Parish Announcements
            </h1>
            <p className="text-sm text-muted-foreground">
              Official news, schedule advisories, and announcements from{" "}
              {PARISH_INFO.name}
            </p>
          </div>
        </div>
      </div>

      {errorMessage ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-destructive/40 bg-destructive/10 p-5 text-sm text-foreground"
        >
          <AlertCircle
            className="mt-0.5 h-5 w-5 shrink-0 text-destructive"
            aria-hidden="true"
          />
          <div>
            <p className="font-semibold">
              Unable to load parish announcements
            </p>
            <p className="text-xs text-muted-foreground">{errorMessage}</p>
          </div>
        </div>
      ) : (
        <AnnouncementsFeed items={items} />
      )}
    </>
  );

  const footer = (
    <footer className="border-t border-border bg-card py-6 text-xs text-muted-foreground">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 sm:flex-row sm:px-6">
        <p>
          <strong>{PARISH_INFO.systemName}</strong> — {PARISH_INFO.name}
        </p>
        <p>Public Parish Channel · No account required to read</p>
      </div>
    </footer>
  );

  if (fromDashboard && user) {
    return (
      <PortalShell
        user={user}
        showParishionerNav={true}
        contentClassName="min-w-0 flex-1 space-y-8"
        footer={footer}
      >
        {pageContent}
      </PortalShell>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <Suspense
        fallback={
          <div className="h-16 border-b border-border bg-card/90" />
        }
      >
        <PublicHeader user={user} />
      </Suspense>

      <main className="mx-auto w-full max-w-5xl flex-1 space-y-8 px-4 py-8 sm:px-6 sm:py-12">
        {pageContent}
      </main>

      {footer}
    </div>
  );
}

