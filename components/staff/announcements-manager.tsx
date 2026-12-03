"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Archive,
  ArchiveRestore,
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  ImagePlus,
  Loader2,
  Megaphone,
  Plus,
  RotateCcw,
  Search,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { AnnouncementCoverImage } from "@/components/announcements/announcement-cover-image";
import {
  archiveAnnouncementAction,
  createAnnouncementAction,
  toggleAnnouncementPublishAction,
  updateAnnouncementAction,
} from "@/lib/actions/admin";
import {
  MAX_ANNOUNCEMENT_IMAGE_ALT_CHARS,
  validateAnnouncementImageFile,
} from "@/lib/utils/announcements";
import { formatManilaTimestamp } from "@/lib/utils/requests-display";

export interface AnnouncementItem {
  id: string;
  title: string;
  body: string;
  imagePath: string | null;
  imageUrl: string | null;
  imageAlt: string | null;
  authorName: string;
  isPublished: boolean;
  publishedAt: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

type AnnouncementFilter = "all" | "published" | "drafts" | "archived";

interface AnnouncementsManagerProps {
  initialAnnouncements: AnnouncementItem[];
}

export function AnnouncementsManager({
  initialAnnouncements,
}: AnnouncementsManagerProps): React.ReactElement {
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();
  const [busyId, setBusyId] = React.useState<string | null>(null);

  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [title, setTitle] = React.useState("");
  const [body, setBody] = React.useState("");
  const [publishNow, setPublishNow] = React.useState(true);
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [localPreviewUrl, setLocalPreviewUrl] = React.useState<string | null>(
    null
  );
  const [existingImageUrl, setExistingImageUrl] = React.useState<string | null>(
    null
  );
  const [removeExistingImage, setRemoveExistingImage] = React.useState(false);
  const [imageAlt, setImageAlt] = React.useState("");

  const [filter, setFilter] = React.useState<AnnouncementFilter>("all");
  const [search, setSearch] = React.useState("");
  const [feedback, setFeedback] = React.useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  React.useEffect(() => {
    if (!selectedFile) {
      setLocalPreviewUrl(null);
      return;
    }
    const objectUrl = URL.createObjectURL(selectedFile);
    setLocalPreviewUrl(objectUrl);
    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [selectedFile]);

  const clearSelectedFile = () => {
    setSelectedFile(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setTitle("");
    setBody("");
    setPublishNow(true);
    clearSelectedFile();
    setExistingImageUrl(null);
    setRemoveExistingImage(false);
    setImageAlt("");
  };

  const handleStartEdit = (item: AnnouncementItem) => {
    setEditingId(item.id);
    setTitle(item.title);
    setBody(item.body);
    clearSelectedFile();
    setExistingImageUrl(item.imageUrl);
    setRemoveExistingImage(false);
    setImageAlt(item.imageAlt ?? "");
    setFeedback(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleImageFileChange = (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0] ?? null;
    if (!file) {
      setSelectedFile(null);
      return;
    }

    const errorMessage = validateAnnouncementImageFile(file);
    if (errorMessage) {
      setFeedback({ type: "error", text: errorMessage });
      event.target.value = "";
      setSelectedFile(null);
      return;
    }

    setFeedback(null);
    setSelectedFile(file);
    setRemoveExistingImage(false);
  };

  const activePreviewUrl =
    localPreviewUrl ?? (!removeExistingImage ? existingImageUrl : null);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFeedback(null);

    const formData = new FormData();
    formData.set("title", title);
    formData.set("body", body);
    if (imageAlt.trim()) {
      formData.set("imageAlt", imageAlt.trim());
    }
    if (selectedFile) {
      formData.set("image", selectedFile);
    }

    startTransition(async () => {
      let result;
      if (editingId) {
        formData.set("id", editingId);
        formData.set("removeImage", removeExistingImage ? "true" : "false");
        result = await updateAnnouncementAction(formData);
      } else {
        formData.set("publishNow", publishNow ? "true" : "false");
        result = await createAnnouncementAction(formData);
      }

      if (result.success) {
        setFeedback({ type: "success", text: result.message });
        resetForm();
        router.refresh();
      } else {
        setFeedback({ type: "error", text: result.message });
      }
    });
  };

  const handleTogglePublish = (item: AnnouncementItem) => {
    setFeedback(null);
    setBusyId(item.id);
    startTransition(async () => {
      const result = await toggleAnnouncementPublishAction({
        id: item.id,
        isPublished: !item.isPublished,
      });
      setBusyId(null);
      setFeedback({
        type: result.success ? "success" : "error",
        text: result.message,
      });
      if (result.success) {
        router.refresh();
      }
    });
  };

  const handleArchiveToggle = (item: AnnouncementItem, restore: boolean) => {
    setFeedback(null);
    setBusyId(item.id);
    startTransition(async () => {
      const result = await archiveAnnouncementAction({
        id: item.id,
        restore,
      });
      setBusyId(null);
      setFeedback({
        type: result.success ? "success" : "error",
        text: result.message,
      });
      if (result.success) {
        if (editingId === item.id && !restore) {
          resetForm();
        }
        router.refresh();
      }
    });
  };

  const counts = React.useMemo(() => {
    let published = 0;
    let drafts = 0;
    let archived = 0;
    for (const item of initialAnnouncements) {
      if (item.archivedAt) {
        archived += 1;
      } else if (item.isPublished) {
        published += 1;
      } else {
        drafts += 1;
      }
    }
    return {
      all: initialAnnouncements.length,
      published,
      drafts,
      archived,
    };
  }, [initialAnnouncements]);

  const filteredAnnouncements = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return initialAnnouncements.filter((item) => {
      if (filter === "published" && (item.archivedAt || !item.isPublished)) {
        return false;
      }
      if (filter === "drafts" && (item.archivedAt || item.isPublished)) {
        return false;
      }
      if (filter === "archived" && !item.archivedAt) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.body.toLowerCase().includes(q) ||
        item.authorName.toLowerCase().includes(q)
      );
    });
  }, [initialAnnouncements, filter, search]);

  return (
    <div className="space-y-6">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
          <p className="text-xs font-medium text-muted-foreground">Total Posts</p>
          <p className="mt-1 text-2xl font-bold text-foreground">{counts.all}</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
          <p className="text-xs font-medium text-muted-foreground">Published</p>
          <p className="mt-1 text-2xl font-bold text-success">{counts.published}</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
          <p className="text-xs font-medium text-muted-foreground">Drafts</p>
          <p className="mt-1 text-2xl font-bold text-warning">{counts.drafts}</p>
        </div>
        <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
          <p className="text-xs font-medium text-muted-foreground">Archived</p>
          <p className="mt-1 text-2xl font-bold text-muted-foreground">
            {counts.archived}
          </p>
        </div>
      </div>

      {/* Feedback banner */}
      {feedback && (
        <div
          role="status"
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm font-medium ${
            feedback.type === "success"
              ? "border-success/40 bg-success/10 text-success"
              : "border-destructive/40 bg-destructive/10 text-destructive"
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Composer / Editor Form */}
      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-2xl border border-border bg-card p-5 shadow-xs sm:p-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
              {editingId ? (
                <Edit3 className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Plus className="h-4 w-4" aria-hidden="true" />
              )}
            </span>
            <h2 className="text-base font-bold text-foreground">
              {editingId ? "Edit Parish Announcement" : "Compose New Announcement"}
            </h2>
          </div>

          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-3 py-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Cancel Editing</span>
            </button>
          )}
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="announcement-title"
              className="text-sm font-semibold text-foreground"
            >
              Announcement Headline <span className="text-destructive">*</span>
            </label>
            <span className="text-xs text-muted-foreground">
              {title.length}/160
            </span>
          </div>
          <input
            id="announcement-title"
            name="title"
            type="text"
            required
            minLength={3}
            maxLength={160}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Updated Parish Office Hours for Holy Week"
            className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="announcement-body"
              className="text-sm font-semibold text-foreground"
            >
              Message Details <span className="text-destructive">*</span>
            </label>
            <span className="text-xs text-muted-foreground">
              {body.length}/4000
            </span>
          </div>
          <textarea
            id="announcement-body"
            name="body"
            required
            minLength={10}
            maxLength={4000}
            rows={5}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Write a clear, respectful notice for parishioners regarding masses, office schedules, or parish advisories..."
            className="w-full rounded-lg border border-input bg-background px-3 py-2.5 text-sm leading-relaxed text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </div>

        {/* Optional Cover Image Upload & Preview */}
        <div className="space-y-3 rounded-xl border border-border bg-muted/25 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <label
                htmlFor="announcement-image"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-foreground"
              >
                <ImagePlus
                  className="h-4 w-4 text-primary"
                  aria-hidden="true"
                />
                <span>Cover Image (Optional)</span>
              </label>
              <p className="text-xs text-muted-foreground">
                Upload a parish poster or banner image (JPG, PNG, or WebP · max
                5 MB).
              </p>
            </div>

            {selectedFile ? (
              <button
                type="button"
                onClick={clearSelectedFile}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-background px-2.5 text-xs font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Clear Selected Image</span>
              </button>
            ) : existingImageUrl && editingId ? (
              removeExistingImage ? (
                <button
                  type="button"
                  onClick={() => setRemoveExistingImage(false)}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-background px-2.5 text-xs font-semibold text-primary transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Keep Current Image</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setRemoveExistingImage(true)}
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-destructive/30 bg-destructive/10 px-2.5 text-xs font-semibold text-destructive transition-colors hover:bg-destructive/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Remove Current Image</span>
                </button>
              )
            ) : null}
          </div>

          <input
            ref={fileInputRef}
            id="announcement-image"
            name="image"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleImageFileChange}
            className="block w-full cursor-pointer rounded-lg border border-input bg-background px-3 py-2 text-xs text-foreground file:mr-3 file:cursor-pointer file:rounded-md file:border-0 file:bg-primary/10 file:px-3 file:py-1 file:text-xs file:font-semibold file:text-primary hover:file:bg-primary/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />

          {removeExistingImage && !selectedFile && (
            <p className="text-xs font-medium text-warning">
              Existing cover image will be removed when you click Save Changes.
            </p>
          )}

          {activePreviewUrl && (
            <div className="space-y-3 pt-1">
              <div className="overflow-hidden rounded-xl border border-border bg-card">
                <p className="border-b border-border bg-muted/40 px-3 py-1.5 text-[11px] font-semibold text-muted-foreground">
                  {selectedFile
                    ? `Selected Preview: ${selectedFile.name}`
                    : "Current Cover Image"}
                </p>
                <div className="p-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={activePreviewUrl}
                    alt={imageAlt.trim() || title.trim() || "Announcement cover preview"}
                    className="max-h-64 w-full rounded-lg object-cover"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="announcement-image-alt"
                    className="text-xs font-semibold text-foreground"
                  >
                    Image Description / Alt Text{" "}
                    <span className="font-normal text-muted-foreground">
                      (Optional, for screen readers)
                    </span>
                  </label>
                  <span
                    id="announcement-image-alt-counter"
                    aria-live={
                      imageAlt.length >= MAX_ANNOUNCEMENT_IMAGE_ALT_CHARS - 20
                        ? "polite"
                        : "off"
                    }
                    className={`text-[11px] font-medium tabular-nums ${
                      imageAlt.length >= MAX_ANNOUNCEMENT_IMAGE_ALT_CHARS
                        ? "text-destructive"
                        : imageAlt.length >= MAX_ANNOUNCEMENT_IMAGE_ALT_CHARS - 20
                        ? "text-warning"
                        : "text-muted-foreground"
                    }`}
                  >
                    {imageAlt.length}/{MAX_ANNOUNCEMENT_IMAGE_ALT_CHARS}
                  </span>
                </div>
                <input
                  id="announcement-image-alt"
                  name="imageAlt"
                  type="text"
                  maxLength={MAX_ANNOUNCEMENT_IMAGE_ALT_CHARS}
                  aria-describedby="announcement-image-alt-counter"
                  value={imageAlt}
                  onChange={(e) =>
                    setImageAlt(
                      e.target.value.slice(0, MAX_ANNOUNCEMENT_IMAGE_ALT_CHARS)
                    )
                  }
                  placeholder="e.g. Holy Week confession and Mass schedule poster"
                  className="h-9 w-full rounded-lg border border-input bg-background px-3 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
          {!editingId ? (
            <label
              htmlFor="announcement-publish-now"
              className="inline-flex cursor-pointer items-center gap-2.5 text-sm text-foreground"
            >
              <input
                id="announcement-publish-now"
                name="publishNow"
                type="checkbox"
                checked={publishNow}
                onChange={(e) => setPublishNow(e.target.checked)}
                className="h-4 w-4 rounded border-input accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
              <span>Publish immediately on public feed & homepage</span>
            </label>
          ) : (
            <p className="text-xs text-muted-foreground">
              Saving edits keeps the announcement&apos;s current publish state.
            </p>
          )}

          <button
            type="submit"
            disabled={isPending}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-xs transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {isPending && !busyId ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Send className="h-4 w-4" aria-hidden="true" />
            )}
            <span>
              {editingId
                ? "Save Changes"
                : publishNow
                ? "Publish Announcement"
                : "Save as Draft"}
            </span>
          </button>
        </div>
      </form>

      {/* Filters + Search */}
      <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div
          className="flex flex-wrap gap-1.5"
          role="group"
          aria-label="Filter announcements by status"
        >
          {(
            [
              { id: "all", label: `All (${counts.all})` },
              { id: "published", label: `Published (${counts.published})` },
              { id: "drafts", label: `Drafts (${counts.drafts})` },
              { id: "archived", label: `Archived (${counts.archived})` },
            ] as const
          ).map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(tab.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  active
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : "bg-muted text-muted-foreground hover:text-foreground"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <search
          aria-label="Search announcements"
          className="relative w-full sm:w-64"
        >
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            id="staff-announcements-search"
            name="q"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search announcements..."
            aria-label="Search announcements"
            className="h-9 w-full rounded-lg border border-input bg-background pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </search>
      </div>

      {/* Announcements List */}
      {filteredAnnouncements.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-border bg-card p-10 text-center">
          <Megaphone
            className="h-8 w-8 text-muted-foreground"
            aria-hidden="true"
          />
          <p className="text-sm font-semibold text-foreground">
            No announcements match this filter
          </p>
          <p className="max-w-md text-xs text-muted-foreground">
            Publish a parish notice above or switch filters to review existing
            drafts and archived advisories.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredAnnouncements.map((item) => {
            const isArchived = Boolean(item.archivedAt);
            const isRowBusy = isPending && busyId === item.id;
            return (
              <article
                key={item.id}
                className={`rounded-2xl border bg-card p-5 shadow-xs transition-colors ${
                  editingId === item.id
                    ? "border-primary ring-1 ring-primary/30"
                    : "border-border"
                }`}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-start">
                    {item.imageUrl && (
                      <div className="w-full shrink-0 sm:w-40">
                        <AnnouncementCoverImage
                          src={item.imageUrl}
                          alt={item.imageAlt ?? item.title}
                          compact
                        />
                      </div>
                    )}

                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        {isArchived ? (
                          <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-semibold text-muted-foreground">
                            Archived
                          </span>
                        ) : item.isPublished ? (
                          <span className="rounded-full bg-success/15 px-2.5 py-0.5 text-xs font-semibold text-success">
                            Published
                          </span>
                        ) : (
                          <span className="rounded-full bg-warning/15 px-2.5 py-0.5 text-xs font-semibold text-warning">
                            Draft
                          </span>
                        )}
                        <h3 className="text-base font-bold text-foreground">
                          {item.title}
                        </h3>
                      </div>

                      <p className="whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
                        {item.body}
                      </p>

                      <p className="pt-1 text-xs text-muted-foreground">
                        Posted by{" "}
                        <span className="font-medium text-foreground">
                          {item.authorName}
                        </span>
                        {" · "}
                        {item.publishedAt
                          ? `Published ${formatManilaTimestamp(item.publishedAt)}`
                          : `Created ${formatManilaTimestamp(item.createdAt)}`}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {!isArchived && (
                      <>
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleStartEdit(item)}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-semibold text-foreground transition-colors hover:bg-muted disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Edit</span>
                        </button>

                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleTogglePublish(item)}
                          className={`inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                            item.isPublished
                              ? "border-border bg-background text-foreground hover:bg-muted"
                              : "border-primary/30 bg-primary text-primary-foreground hover:bg-primary/90"
                          }`}
                        >
                          {isRowBusy ? (
                            <Loader2
                              className="h-3.5 w-3.5 animate-spin"
                              aria-hidden="true"
                            />
                          ) : item.isPublished ? (
                            <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                          ) : (
                            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                          <span>{item.isPublished ? "Unpublish" : "Publish"}</span>
                        </button>
                      </>
                    )}

                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleArchiveToggle(item, isArchived)}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {isArchived ? (
                        <ArchiveRestore
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                      ) : (
                        <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>{isArchived ? "Restore" : "Archive"}</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
