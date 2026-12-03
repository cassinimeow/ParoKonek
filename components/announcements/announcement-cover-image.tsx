"use client";

import * as React from "react";
import Image from "next/image";

interface AnnouncementCoverImageProps {
  src: string;
  alt: string;
  /** Prioritize loading for the top above-the-fold announcement image. */
  priority?: boolean;
  /** Compact 16:9 thumbnail vs full card cover poster. */
  compact?: boolean;
  className?: string;
}

/**
 * Responsive, zero-CLS announcement cover poster using semantic Tailwind tokens
 * and graceful fallback if a cover image fails to load.
 */
export function AnnouncementCoverImage({
  src,
  alt,
  priority = false,
  compact = false,
  className = "",
}: AnnouncementCoverImageProps): React.ReactElement | null {
  const [failed, setFailed] = React.useState(false);

  React.useEffect(() => {
    setFailed(false);
  }, [src]);

  if (failed || !src) {
    return null;
  }

  return (
    <figure
      className={`relative overflow-hidden rounded-xl border border-border bg-muted/40 ${
        compact ? "aspect-[16/9]" : "aspect-[16/9] max-h-80 w-full"
      } ${className}`}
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
        className="h-full w-full object-cover"
      />
    </figure>
  );
}
