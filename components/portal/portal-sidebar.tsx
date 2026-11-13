"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Megaphone, CalendarDays, PanelLeftClose } from "lucide-react";

const SIDEBAR_LINKS = [
  {
    href: "/",
    matchPrefix: null,
    label: "Home",
    icon: Home,
  },
  {
    href: "/announcements?from=dashboard",
    matchPrefix: "/announcements",
    label: "Announcements",
    icon: Megaphone,
  },
  {
    href: "/schedules?from=dashboard",
    matchPrefix: "/schedules",
    label: "Schedules",
    icon: CalendarDays,
  },
] as const;

interface PortalSidebarProps {
  isDesktopOpen: boolean;
  isMobileOpen: boolean;
  onCollapseDesktop: () => void;
  onCloseMobile: () => void;
}

export function PortalSidebar({
  isDesktopOpen,
  isMobileOpen,
  onCollapseDesktop,
  onCloseMobile,
}: PortalSidebarProps): React.ReactElement | null {
  const pathname = usePathname();

  if (!isDesktopOpen && !isMobileOpen) {
    return null;
  }

  const visibilityClasses = [
    isMobileOpen ? "block" : "hidden",
    isDesktopOpen ? "md:block" : "md:hidden",
  ].join(" ");

  return (
    <aside
      aria-label="Parish public navigation"
      className={`${visibilityClasses} w-full shrink-0 print:hidden md:sticky md:top-24 md:w-52 md:self-start lg:w-56`}
    >
      <div className="rounded-xl border border-border bg-card p-2 shadow-xs">
        <div className="flex items-center justify-between px-3 pb-1.5 pt-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Parish Pages
          </p>
          <button
            type="button"
            onClick={onCollapseDesktop}
            aria-label="Collapse parish sidebar"
            title="Collapse sidebar"
            className="hidden md:inline-flex items-center justify-center rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <PanelLeftClose className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>

        <nav className="flex flex-col gap-1">
          {SIDEBAR_LINKS.map((item) => {
            const isActive = item.matchPrefix
              ? pathname.startsWith(item.matchPrefix)
              : pathname === "/";
            const Icon = item.icon;

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onCloseMobile}
                className={`inline-flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                  isActive
                    ? "bg-accent font-semibold text-accent-foreground"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </aside>
  );
}
