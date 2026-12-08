"use client";

import * as React from "react";
import { ChevronDown, ChevronUp } from "lucide-react";

interface ExpandableAnnouncementBodyProps {
  body: string;
  clampLines?: 3 | 4;
  className?: string;
}

const CLAMP_CLASSES: Record<3 | 4, string> = {
  3: "line-clamp-3",
  4: "line-clamp-4",
};

/**
 * Clamps long announcement copy cleanly to 3 or 4 lines and reveals an
 * accessible "See details" / "See less" toggle only when text actually
 * overflows its container.
 */
export function ExpandableAnnouncementBody({
  body,
  clampLines = 3,
  className = "",
}: ExpandableAnnouncementBodyProps): React.ReactElement {
  const [expanded, setExpanded] = React.useState(false);
  const [isOverflowing, setIsOverflowing] = React.useState(false);
  const textRef = React.useRef<HTMLParagraphElement | null>(null);
  const contentId = React.useId();

  React.useLayoutEffect(() => {
    const el = textRef.current;
    if (!el) return;

    const measure = () => {
      if (expanded) return;
      setIsOverflowing(el.scrollHeight > el.clientHeight + 2);
    };

    measure();

    if (typeof ResizeObserver !== "undefined") {
      const observer = new ResizeObserver(measure);
      observer.observe(el);
      return () => observer.disconnect();
    }
    return undefined;
  }, [body, clampLines, expanded]);

  return (
    <div className="space-y-1.5">
      <p
        id={contentId}
        ref={textRef}
        className={`whitespace-pre-line ${
          expanded ? "" : CLAMP_CLASSES[clampLines]
        } ${className}`}
      >
        {body}
      </p>

      {(isOverflowing || expanded) && (
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={contentId}
          onClick={() => setExpanded((prev) => !prev)}
          className="inline-flex min-h-8 items-center gap-1 rounded px-1 py-0.5 text-xs font-semibold text-primary underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <span>{expanded ? "See less" : "See details"}</span>
          {expanded ? (
            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </button>
      )}
    </div>
  );
}
