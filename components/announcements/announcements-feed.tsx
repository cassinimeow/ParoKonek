"use client";

import * as React from "react";
import { Search, Megaphone, Calendar } from "lucide-react";
import { AnnouncementCoverImage } from "@/components/announcements/announcement-cover-image";

export interface AnnouncementItem {
  id: string;
  title: string;
  body: string;
  image_url?: string | null;
  image_alt?: string | null;
  published_at: string | null;
  created_at: string;
}

interface AnnouncementsFeedProps {
  items: AnnouncementItem[];
}

function formatDate(iso: string | null, fallback: string): string {
  const date = new Date(iso ?? fallback);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-PH", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

export function AnnouncementsFeed({
  items,
}: AnnouncementsFeedProps): React.ReactElement {
  const [query, setQuery] = React.useState("");

  const filtered = React.useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return items;
    return items.filter(
      (item) =>
        item.title.toLowerCase().includes(trimmed) ||
        item.body.toLowerCase().includes(trimmed)
    );
  }, [items, query]);

  return (
    <div className="space-y-6">
      {/* Search bar */}
      <search aria-label="Filter announcements">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-md">
            <Search
              className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              id="announcements-search"
              name="q"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search parish announcements..."
              aria-label="Search parish announcements"
              className="w-full rounded-lg border border-input bg-card py-2 pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            />
          </div>
          <p className="text-xs text-muted-foreground">
            Showing <strong>{filtered.length}</strong> of{" "}
            <strong>{items.length}</strong> published{" "}
            {items.length === 1 ? "announcement" : "announcements"}
          </p>
        </div>
      </search>

      {/* Announcements list or empty state */}
      {filtered.length > 0 ? (
        <div className="space-y-4">
          {filtered.map((item, idx) => {
            const isLead = idx === 0 && !query.trim();
            return (
              <article
                key={item.id}
                className={
                  isLead
                    ? "space-y-4 rounded-lg border border-border border-l-4 border-l-gold bg-card p-6"
                    : "space-y-4 rounded-lg border border-border bg-card p-6"
                }
              >
                {item.image_url && (
                  <AnnouncementCoverImage
                    src={item.image_url}
                    alt={item.image_alt ?? item.title}
                    priority={idx === 0}
                  />
                )}

                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-md bg-secondary px-2.5 py-1 text-xs font-semibold text-secondary-foreground">
                      <Megaphone className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {isLead
                          ? "Latest Parish Announcement"
                          : "Official Parish Announcement"}
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                      <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                      <time dateTime={item.published_at ?? item.created_at}>
                        {formatDate(item.published_at, item.created_at)}
                      </time>
                    </span>
                  </div>

                  <h2 className="font-display text-xl font-bold text-card-foreground sm:text-2xl">
                    {item.title}
                  </h2>

                  <p className="max-w-[68ch] whitespace-pre-line text-base leading-relaxed text-muted-foreground">
                    {item.body}
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="rounded-lg border border-border bg-card p-8 text-center space-y-2">
          <Megaphone
            className="mx-auto h-8 w-8 text-muted-foreground"
            aria-hidden="true"
          />
          <h3 className="text-base font-semibold text-foreground">
            {items.length === 0
              ? "No published announcements yet"
              : "No announcements match your search"}
          </h3>
          <p className="text-sm text-muted-foreground">
            {items.length === 0
              ? "Check back soon for parish schedule updates and advisories."
              : "Try clearing your search keyword to view all parish announcements."}
          </p>
        </div>
      )}
    </div>
  );
}

