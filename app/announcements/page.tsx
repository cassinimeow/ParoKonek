import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Megaphone, AlertCircle } from "lucide-react";
import { PublicHeader } from "@/components/public-header";
import { resolvePublicPagePortalState } from "@/components/portal/portal-nav-items";
import { PortalShell } from "@/components/portal/portal-shell";
import { SiteFooter } from "@/components/site-footer";
import {
  AnnouncementsFeed,
  type AnnouncementItem,
} from "@/components/announcements/announcements-feed";
import { PARISH_INFO } from "@/lib/constants/parish";
import { createClient } from "@/lib/supabase/server";
import { getCurrentHeaderUser } from "@/lib/supabase/auth-user";
import { getAnnouncementImagePublicUrl } from "@/lib/utils/announcements";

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
    .select("id, title, body, image_path, image_alt, published_at, created_at")
    .eq("is_published", true)
    .is("archived_at", null)
    .order("published_at", { ascending: false });

  return {
    items: (data ?? []).map((row) => ({
      id: row.id,
      title: row.title,
      body: row.body,
      image_url: getAnnouncementImagePublicUrl(row.image_path),
      image_alt: row.image_alt,
      published_at: row.published_at,
      created_at: row.created_at,
    })),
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

  const { inPortal, backHref, backLabel } = resolvePublicPagePortalState(
    user?.role,
    params.from
  );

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
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-brand text-brand-foreground">
            <Megaphone className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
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
    <SiteFooter channelNote="Public Parish Channel · No account required to read" />
  );

  if (inPortal && user) {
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
          <div className="sticky top-0 z-40 h-16 border-b border-border bg-card print:hidden" />
        }
      >
        <PublicHeader user={user} />
      </Suspense>

      <main
        id="main-content"
        tabIndex={-1}
        className="pk-page-settle relative z-0 mx-auto w-full max-w-5xl flex-1 space-y-8 px-4 py-8 focus:outline-none sm:px-6 sm:py-12"
      >
        {pageContent}
      </main>

      {footer}
    </div>
  );
}

