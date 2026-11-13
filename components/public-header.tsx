"use client";

import * as React from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  LogIn,
  UserPlus,
  LayoutDashboard,
  LogOut,
  Megaphone,
  CalendarDays,
  PanelLeftOpen,
  PanelLeftClose,
} from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { AuthSheet, type AuthTab } from "@/components/auth/auth-sheet";
import {
  PARISHIONER_NAV_ITEMS,
  STAFF_NAV_ITEMS,
} from "@/components/portal/portal-nav-items";
import { signOutAction } from "@/lib/actions/auth";
import { PARISH_INFO } from "@/lib/constants/parish";
import type { UserRole } from "@/types/database";

export interface PublicHeaderUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
}

interface PublicHeaderProps {
  user: PublicHeaderUser | null;
  isDesktopSidebarOpen?: boolean;
  onToggleDesktopSidebar?: () => void;
  isMobileSidebarOpen?: boolean;
  onToggleMobileSidebar?: () => void;
}

export function PublicHeader({
  user,
  isDesktopSidebarOpen = true,
  onToggleDesktopSidebar,
  isMobileSidebarOpen = false,
  onToggleMobileSidebar,
}: PublicHeaderProps): React.ReactElement {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();

  const authParam = searchParams.get("auth");
  const nextParam = searchParams.get("next");
  const errorParam = searchParams.get("error");

  const [sheetOpen, setSheetOpen] = React.useState(false);
  const [activeTab, setActiveTab] = React.useState<AuthTab>("login");

  React.useEffect(() => {
    if (!user && (authParam === "login" || authParam === "signup")) {
      setActiveTab(authParam);
      setSheetOpen(true);
    }
  }, [authParam, user]);

  React.useEffect(() => {
    const handleOpenAuthEvent = (event: Event) => {
      const customEvent = event as CustomEvent<{ tab?: AuthTab }>;
      setActiveTab(customEvent.detail?.tab ?? "login");
      setSheetOpen(true);
    };

    window.addEventListener("parokonek:open-auth", handleOpenAuthEvent);
    return () =>
      window.removeEventListener("parokonek:open-auth", handleOpenAuthEvent);
  }, []);

  const openAuthSheet = (tab: AuthTab) => {
    setActiveTab(tab);
    setSheetOpen(true);
  };

  const closeAuthSheet = () => {
    setSheetOpen(false);
    if (authParam || errorParam) {
      router.replace(pathname, { scroll: false });
    }
  };

  const initialBanner =
    errorParam === "verification_failed"
      ? "Email verification link expired or was already used. Please log in or request a new verification link."
      : nextParam
      ? "Please sign in to access your parishioner portal."
      : null;

  const dashboardHref =
    user?.role === "staff" || user?.role === "admin" ? "/staff" : "/home";

  const isInPortal =
    Boolean(user) &&
    (["/home", "/services", "/ticket", "/profile", "/staff"].some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
    ) ||
      searchParams.get("from") === "dashboard");

  const fromQuery = isInPortal ? "?from=dashboard" : "";

  const portalNavItems =
    user?.role === "staff" || user?.role === "admin"
      ? STAFF_NAV_ITEMS
      : PARISHIONER_NAV_ITEMS;

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-border bg-card/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          {/* Left: Sidebar toggle (portal), Brand identity & navigation links */}
          <div className="flex items-center gap-3 sm:gap-5">
            {isInPortal && onToggleDesktopSidebar && (
              <button
                type="button"
                onClick={onToggleDesktopSidebar}
                aria-label={
                  isDesktopSidebarOpen
                    ? "Collapse parish sidebar"
                    : "Expand parish sidebar"
                }
                aria-expanded={isDesktopSidebarOpen}
                title={
                  isDesktopSidebarOpen
                    ? "Collapse parish sidebar"
                    : "Expand parish sidebar"
                }
                className="hidden md:inline-flex items-center justify-center rounded-lg border border-border bg-card p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                {isDesktopSidebarOpen ? (
                  <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            )}

            {isInPortal && onToggleMobileSidebar && (
              <button
                type="button"
                onClick={onToggleMobileSidebar}
                aria-label={
                  isMobileSidebarOpen
                    ? "Close parish sidebar"
                    : "Open parish sidebar"
                }
                aria-expanded={isMobileSidebarOpen}
                className="inline-flex md:hidden items-center justify-center rounded-lg border border-border bg-card p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              >
                {isMobileSidebarOpen ? (
                  <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            )}

            <Link
              href="/"
              className="flex items-center gap-3 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <Image
                src="/parokonek-logo.jpg"
                alt="ParoKonek Logo"
                width={40}
                height={40}
                className="h-10 w-10 shrink-0 rounded-lg border border-border bg-white object-cover shadow-xs"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-lg font-bold tracking-tight text-primary">
                    {PARISH_INFO.systemName}
                  </span>
                  <span
                    className={`hidden rounded-full bg-gold px-2.5 py-0.5 text-xs font-semibold text-gold-foreground ${
                      isInPortal ? "xl:inline-block" : "sm:inline-block"
                    }`}
                  >
                    Official Portal
                  </span>
                </div>
                <p
                  className={`truncate text-xs text-muted-foreground ${
                    isInPortal ? "hidden lg:block" : ""
                  }`}
                >
                  {PARISH_INFO.name}
                </p>
              </div>
            </Link>

            {!isInPortal ? (
              <nav aria-label="Public navigation" className="hidden md:flex items-center gap-1">
                <Link
                  href="/"
                  className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                    pathname === "/"
                      ? "bg-accent text-accent-foreground"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  }`}
                >
                  Home
                </Link>
                <Link
                  href={`/announcements${fromQuery}`}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                    pathname.startsWith("/announcements")
                      ? "bg-accent text-accent-foreground"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  }`}
                >
                  <Megaphone className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Announcements</span>
                </Link>
                <Link
                  href={`/schedules${fromQuery}`}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                    pathname.startsWith("/schedules")
                      ? "bg-accent text-accent-foreground"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  }`}
                >
                  <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Schedules</span>
                </Link>
              </nav>
            ) : (
              <nav aria-label="Portal navigation" className="hidden md:flex items-center gap-1">
                {portalNavItems.map((item) => {
                  const isActive =
                    pathname === item.href ||
                    pathname.startsWith(`${item.href}/`);
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring lg:px-3 ${
                        isActive
                          ? "bg-primary font-semibold text-primary-foreground shadow-xs"
                          : "text-muted-foreground hover:bg-muted hover:text-foreground"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </nav>
            )}
          </div>

          {/* Right: Theme toggle & Auth actions */}
          <div className="flex items-center gap-2 sm:gap-2.5">
            <ThemeToggle />

            {user ? (
              <div className="flex items-center gap-2">
                {!isInPortal && (
                  <Link
                    href={dashboardHref}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-sm font-semibold text-primary-foreground shadow-xs transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
                    <span className="hidden sm:inline">My Portal</span>
                  </Link>
                )}
                <form action={signOutAction}>
                  <button
                    type="submit"
                    aria-label="Sign out"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-2 text-sm font-medium text-card-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                    <span className="hidden sm:inline">Sign Out</span>
                  </button>
                </form>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => openAuthSheet("login")}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3.5 py-2 text-sm font-semibold text-card-foreground shadow-xs transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <LogIn className="h-4 w-4 text-primary" aria-hidden="true" />
                  <span>Log In</span>
                </button>
                <button
                  type="button"
                  onClick={() => openAuthSheet("signup")}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-sm font-semibold text-primary-foreground shadow-xs transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                  <span>Sign Up</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <AuthSheet
        open={sheetOpen}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onClose={closeAuthSheet}
        nextPath={nextParam}
        initialBanner={initialBanner}
      />
    </>
  );
}

