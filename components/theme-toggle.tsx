"use client";

import * as React from "react";
import { flushSync } from "react-dom";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";

interface ViewTransitionLike {
  ready: Promise<void>;
}

interface DocumentWithViewTransition {
  startViewTransition?: (callback: () => void) => ViewTransitionLike;
}

export function ThemeToggle({
  showLabelOnMobile = false,
}: {
  showLabelOnMobile?: boolean;
} = {}): React.ReactElement {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  const isDark = mounted && resolvedTheme === "dark";
  const labelClassName = showLabelOnMobile ? undefined : "hidden sm:inline";

  const handleToggle = (event: React.MouseEvent<HTMLButtonElement>) => {
    const nextTheme = isDark ? "light" : "dark";
    const doc =
      typeof document !== "undefined"
        ? (document as DocumentWithViewTransition)
        : undefined;

    if (
      !doc ||
      typeof doc.startViewTransition !== "function" ||
      typeof window === "undefined" ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      setTheme(nextTheme);
      return;
    }

    const rect = event.currentTarget.getBoundingClientRect();
    const x = rect.left + rect.width / 2;
    const y = rect.top + rect.height / 2;
    const endRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    );

    const transition = doc.startViewTransition(() => {
      document.documentElement.classList.toggle("dark", nextTheme === "dark");
      document.documentElement.style.colorScheme = nextTheme;
      flushSync(() => {
        setTheme(nextTheme);
      });
    });

    transition.ready
      .then(() => {
        document.documentElement.animate(
          {
            clipPath: [
              `circle(0px at ${x}px ${y}px)`,
              `circle(${endRadius}px at ${x}px ${y}px)`,
            ],
          },
          {
            duration: 460,
            easing: "cubic-bezier(0.16, 1, 0.3, 1)",
            pseudoElement: "::view-transition-new(root)",
          }
        );
      })
      .catch(() => {
        // Ignore aborted transitions when rapidly toggling
      });
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-label={
        mounted
          ? `Switch to ${isDark ? "light" : "dark"} mode`
          : "Toggle color theme"
      }
      className={`pk-press inline-flex min-h-10 min-w-10 items-center justify-center gap-2 rounded-md border border-border bg-card text-sm font-medium text-card-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
        showLabelOnMobile ? "px-3 py-2" : "px-2.5 py-2 sm:px-3"
      }`}
    >
      {mounted ? (
        isDark ? (
          <>
            <Sun className="h-4 w-4 text-gold" aria-hidden="true" />
            <span className={labelClassName}>Light</span>
          </>
        ) : (
          <>
            <Moon className="h-4 w-4 text-primary" aria-hidden="true" />
            <span className={labelClassName}>Dark</span>
          </>
        )
      ) : (
        <span className={showLabelOnMobile ? "inline-block h-4 w-12" : "inline-block h-4 w-4 sm:w-12"} />
      )}
    </button>
  );
}

