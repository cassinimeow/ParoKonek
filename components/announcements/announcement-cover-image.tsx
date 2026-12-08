"use client";

import * as React from "react";
import Image from "next/image";
import { Maximize2, X } from "lucide-react";

interface AnnouncementCoverImageProps {
  src: string;
  alt: string;
  /** Prioritize loading for the top above-the-fold announcement image. */
  priority?: boolean;
  /** Compact 16:9 thumbnail vs full card cover poster. */
  compact?: boolean;
  /** Allow opening full-size uncropped poster in an accessible modal dialog. */
  enableLightbox?: boolean;
  className?: string;
}

const DIALOG_CLOSED_BY_ANY: Record<string, string> = {
  closedby: "any",
};

/**
 * Responsive, zero-CLS announcement cover poster using semantic Tailwind tokens,
 * graceful fallback if a cover image fails to load, and an accessible native
 * `<dialog>` poster lightbox so cropped feed posters can be viewed in full.
 */
export function AnnouncementCoverImage({
  src,
  alt,
  priority = false,
  compact = false,
  enableLightbox = true,
  className = "",
}: AnnouncementCoverImageProps): React.ReactElement | null {
  const [failed, setFailed] = React.useState(false);
  const dialogRef = React.useRef<HTMLDialogElement | null>(null);
  const titleId = React.useId();

  React.useEffect(() => {
    setFailed(false);
  }, [src]);

  // Fallback light-dismiss for browsers without native `<dialog closedby="any">` (e.g., Safari)
  React.useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !enableLightbox) return;
    if ("closedBy" in HTMLDialogElement.prototype) return;

    let pressedOutside = false;
    const isOutsideDialog = (event: PointerEvent): boolean => {
      const rect = dialog.getBoundingClientRect();
      return (
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom
      );
    };

    const handlePointerDown = (event: PointerEvent) => {
      pressedOutside = isOutsideDialog(event);
    };

    const handlePointerUp = (event: PointerEvent) => {
      if (pressedOutside && isOutsideDialog(event)) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener("pointerdown", handlePointerDown);
    dialog.addEventListener("pointerup", handlePointerUp);
    return () => {
      dialog.removeEventListener("pointerdown", handlePointerDown);
      dialog.removeEventListener("pointerup", handlePointerUp);
    };
  }, [enableLightbox]);

  if (failed || !src) {
    return null;
  }

  const imageFrameClass = `relative overflow-hidden rounded-xl border border-border bg-muted/40 ${
    compact ? "aspect-[16/9]" : "aspect-[16/9] max-h-80 w-full"
  } ${className}`;

  if (!enableLightbox) {
    return (
      <figure className={imageFrameClass}>
        <Image
          src={src}
          alt={alt}
          width={960}
          height={540}
          unoptimized
          loading={priority ? "eager" : "lazy"}
          fetchPriority={priority ? "high" : undefined}
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      </figure>
    );
  }

  const openLightbox = () => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) {
      dialog.showModal();
    }
  };

  const closeLightbox = () => {
    dialogRef.current?.close();
  };

  return (
    <>
      <button
        type="button"
        onClick={openLightbox}
        aria-label={`View full poster: ${alt}`}
        className={`group block w-full cursor-zoom-in text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${imageFrameClass}`}
      >
        <Image
          src={src}
          alt={alt}
          width={960}
          height={540}
          unoptimized
          loading={priority ? "eager" : "lazy"}
          fetchPriority={priority ? "high" : undefined}
          onError={() => setFailed(true)}
          className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-md border border-border/80 bg-card/90 px-2 py-1 text-xs font-semibold text-foreground shadow-xs backdrop-blur-xs transition-opacity group-hover:opacity-100 sm:opacity-90"
        >
          <Maximize2 className="h-3 w-3 text-primary" />
          <span>View poster</span>
        </span>
      </button>

      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        {...(DIALOG_CLOSED_BY_ANY as React.DialogHTMLAttributes<HTMLDialogElement>)}
        className="m-auto max-h-[92vh] max-w-[min(94vw,64rem)] w-fit flex-col overflow-hidden rounded-xl border border-border bg-card p-0 text-foreground shadow-xl open:flex backdrop:bg-foreground/70 backdrop:backdrop-blur-xs"
      >
        <div className="flex items-center justify-between gap-3 border-b border-border bg-card px-4 py-3">
          <h1
            id={titleId}
            className="truncate font-display text-sm font-bold text-foreground sm:text-base"
          >
            {alt}
          </h1>
          <button
            type="button"
            onClick={closeLightbox}
            aria-label="Close full poster"
            className="inline-flex min-h-9 min-w-9 shrink-0 items-center justify-center rounded-md border border-border bg-background text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex items-center justify-center overflow-auto bg-muted/40 p-2 sm:p-4">
          <Image
            src={src}
            alt={alt}
            width={1600}
            height={900}
            unoptimized
            className="h-auto max-h-[78vh] w-auto max-w-[90vw] rounded-lg object-contain"
          />
        </div>
      </dialog>
    </>
  );
}
