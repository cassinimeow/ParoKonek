"use client";

import * as React from "react";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";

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

  return (
    <button
      type="button"
      onClick={() => setTheme(isDark ? "light" : "dark")}
      aria-label={
        mounted
          ? `Switch to ${isDark ? "light" : "dark"} mode`
          : "Toggle color theme"
      }
      className={`inline-flex min-h-9 min-w-9 items-center justify-center gap-2 rounded-lg border border-border bg-card text-sm font-medium text-card-foreground shadow-xs transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
        showLabelOnMobile ? "px-3 py-2" : "px-2.5 py-1.5 sm:px-3 sm:py-2"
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

