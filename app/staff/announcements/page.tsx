import * as React from "react";
import Link from "next/link";
import { AlertCircle, ExternalLink, Megaphone } from "lucide-react";
import { PortalShell } from "@/components/portal/portal-shell";
import {
  AnnouncementsManager,
  type AnnouncementItem,
} from "@/components/staff/announcements-manager";
import { createClient } from "@/lib/supabase/server";
import { getAnnouncementImagePublicUrl } from "@/lib/utils/announcements";
import {
  fetchProfileMap,
  requireStaffPageUser,
} from "@/lib/supabase/staff-queries";

export const dynamic = "force-dynamic";

export default async function StaffAnnouncementsPage(): Promise<React.ReactElement> {
  const user = await requireStaffPageUser("/staff/announcements");
  const supabase = await createClient();

  if (!supabase) {
    return (
      <PortalShell user={user} contentClassName="min-w-0 w-full flex-1 space-y-6">
        <div className="rounded-2xl border border-destructive/30 bg-destructive/10 p-6 text-sm text-destructive">
          <AlertCircle className="mr-2 inline h-4 w-4" aria-hidden="true" />
          Database connection is not configured.
        </div>
      </PortalShell>
    );
  }

  const { data: rows, error } = await supabase
    .from("announcements")
    .select("*")
    .order("created_at", { ascending: false });

  const authorIds = Array.from(
    new Set(
      (rows ?? [])
        .map((row) => row.posted_by)
        .filter((id): id is string => Boolean(id))
    )
  );
  const profileMap = await fetchProfileMap(supabase, authorIds);

  const items: AnnouncementItem[] = (rows ?? []).map((row) => ({
    id: row.id,
    title: row.title,
    body: row.body,
    imagePath: row.image_path,
    imageUrl: getAnnouncementImagePublicUrl(row.image_path),
    imageAlt: row.image_alt,
    authorName:
      (row.posted_by ? profileMap.get(row.posted_by)?.full_name : null) ||
      "Parish Staff",
    isPublished: row.is_published,
    publishedAt: row.published_at,
    archivedAt: row.archived_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }));

  return (
    <PortalShell user={user} contentClassName="min-w-0 w-full flex-1 space-y-6">
      <div className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-6 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-primary">
            <Megaphone className="h-3.5 w-3.5" aria-hidden="true" />
            Parish Communications
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Announcements Composer
          </h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            Publish official parish advisories, schedule updates, and holiday
            notices to the homepage and public Announcements page.
          </p>
        </div>

        <Link
          href="/announcements?from=dashboard"
          className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg border border-border bg-background px-4 text-sm font-semibold text-foreground shadow-xs transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <ExternalLink className="h-4 w-4 text-primary" aria-hidden="true" />
          <span>View Public Feed</span>
        </Link>
      </div>

      {error ? (
        <div className="rounded-2xl border border-destructive/30 bg-destructive/10 p-6 text-sm text-destructive">
          <AlertCircle className="mr-2 inline h-4 w-4" aria-hidden="true" />
          Could not load parish announcements right now. Please refresh and try
          again.
        </div>
      ) : (
        <AnnouncementsManager initialAnnouncements={items} />
      )}
    </PortalShell>
  );
}
