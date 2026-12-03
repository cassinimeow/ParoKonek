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
  Menu,
} from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { AuthSheet, type AuthTab } from "@/components/auth/auth-sheet";
import {
  getHeaderPortalNavItems,
  isStaffOrAdminRole,
} from "@/components/portal/portal-nav-items";
import { RealtimeRefreshSync } from "@/components/realtime/realtime-refresh-sync";
import { NotificationBell } from "@/components/notifications/notification-bell";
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
  isSidebarOpen?: boolean;
  onToggleSidebar?: () => void;
}

export function PublicHeader({
  user,
  isSidebarOpen = false,
  onToggleSidebar,
}: PublicHeaderProps): React.ReactElement {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();

  const authParam = searchParams.get("auth");
  const nextParam = searchParams.get("next");
  const errorParam = searchParams.get("error");
  const sessionRevokedParam = searchParams.get("session_revoked");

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
    if (authParam || errorParam || sessionRevokedParam) {
      router.replace(pathname, { scroll: false });
    }
  };

  const initialBanner =
    sessionRevokedParam === "1"
      ? "This device was signed out remotely from your account settings. Please sign in again if you still need access."
      : errorParam === "verification_failed"
      ? "Email verification link expired or was already used. Please log in or request a new verification link."
      : nextParam
      ? "Please sign in to access your parishioner portal."
      : null;

  const isStaffOrAdmin = isStaffOrAdminRole(user?.role);
  const dashboardHref = isStaffOrAdmin ? "/staff" : "/home";
  const logoHref = isStaffOrAdmin ? "/staff" : "/";

  const isPublicInfoRoute =
    pathname.startsWith("/announcements") || pathname.startsWith("/schedules");

  const isInPortal =
    Boolean(user) &&
    (["/home", "/services", "/ticket", "/profile", "/staff"].some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
    ) ||
      (isPublicInfoRoute && isStaffOrAdmin) ||
      searchParams.get("from") === "dashboard");

  const fromQuery = isInPortal ? "?from=dashboard" : "";

  const portalNavItems = getHeaderPortalNavItems(user?.role);

  const allPublicNavItems = [
    {
      href: "/",
      label: "Home",
      active: pathname === "/",
      icon: null,
      staffVisible: false,
    },
    {
      href: `/announcements${fromQuery}`,
      label: "Announcements",
      active: pathname.startsWith("/announcements"),
      icon: Megaphone,
      staffVisible: true,
    },
    {
      href: `/schedules${fromQuery}`,
      label: "Schedules",
      active: pathname.startsWith("/schedules"),
      icon: CalendarDays,
      staffVisible: true,
    },
  ];

  const publicNavItems = isStaffOrAdmin
    ? allPublicNavItems.filter((item) => item.staffVisible)
    : allPublicNavItems;

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-border bg-card/90 backdrop-blur-md print:hidden">
        <div className="flex w-full items-center gap-3 px-3 py-3.5 sm:px-5">
          {isInPortal && onToggleSidebar && (
            <button
              type="button"
              onClick={onToggleSidebar}
              aria-label={
                isSidebarOpen
                  ? "Close navigation menu"
                  : "Open navigation menu"
              }
              aria-expanded={isSidebarOpen}
              title={
                isSidebarOpen
                  ? "Close navigation menu"
                  : "Open navigation menu"
              }
              className="inline-flex shrink-0 items-center justify-center rounded-lg border border-border bg-card p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
          )}

          <div className="mx-auto flex min-w-0 w-full max-w-6xl flex-1 items-center justify-between gap-2 sm:gap-3 sm:px-1">
            {/* Left: Brand identity & navigation links */}
            <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-5">

            <Link
              href={logoHref}
              className="flex min-w-0 items-center gap-2.5 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:gap-3"
            >
              <Image
                src="/parokonek-logo.jpg"
                alt="ParoKonek Logo"
                width={40}
                height={40}
                className="h-9 w-9 shrink-0 rounded-lg border border-border bg-white object-cover shadow-xs sm:h-10 sm:w-10"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="shrink-0 text-base font-bold tracking-tight text-primary sm:text-lg">
                    {PARISH_INFO.systemName}
                  </span>
                  <span
                    className={`hidden shrink-0 rounded-full bg-gold px-2.5 py-0.5 text-xs font-semibold text-gold-foreground ${
                      isInPortal ? "2xl:inline-block" : "sm:inline-block"
                    }`}
                  >
                    Official Portal
                  </span>
                </div>
                <p
                  className={`truncate text-[11px] text-muted-foreground sm:text-xs ${
                    isInPortal ? "hidden lg:block" : ""
                  }`}
                >
                  {PARISH_INFO.name}
                </p>
              </div>
            </Link>

            {!isInPortal ? (
              <nav aria-label="Primary" className="hidden md:flex items-center gap-1">
                {publicNavItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={item.active ? "page" : undefined}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                        item.active
                          ? "border border-primary/20 bg-accent font-semibold text-accent-foreground"
                          : "font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                      }`}
                    >
                      {Icon && <Icon className="h-3.5 w-3.5" aria-hidden="true" />}
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </nav>
            ) : (
              <nav aria-label="Portal" className="hidden md:flex items-center gap-1">
                {portalNavItems.map((item) => {
                  const isActive = item.exact
                    ? pathname === item.href
                    : pathname === item.href ||
                      pathname.startsWith(`${item.href}/`);
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={isActive ? "page" : undefined}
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

          {/* Right: Notifications, Theme toggle & Auth actions */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
            {user && (
              <NotificationBell userId={user.id} userRole={user.role} />
            )}
            <ThemeToggle />

            {user ? (
              <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                {!isInPortal && (
                  <Link
                    href={dashboardHref}
                    aria-label="My Portal"
                    className="inline-flex min-h-9 shrink-0 whitespace-nowrap items-center gap-1.5 rounded-lg bg-primary px-2.5 py-1.5 text-xs font-semibold text-primary-foreground shadow-xs transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:px-3.5 sm:py-2 sm:text-sm"
                  >
                    <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
                    <span className="hidden sm:inline">My Portal</span>
                  </Link>
                )}
                <form action={signOutAction}>
                  <button
                    type="submit"
                    aria-label="Sign out"
                    className="inline-flex min-h-9 shrink-0 whitespace-nowrap items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-medium text-card-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:px-3 sm:py-2 sm:text-sm"
                  >
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                    <span className="hidden sm:inline">Sign Out</span>
                  </button>
                </form>
              </div>
            ) : (
              <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                <button
                  type="button"
                  onClick={() => openAuthSheet("login")}
                  className="inline-flex min-h-9 shrink-0 whitespace-nowrap items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs font-semibold text-card-foreground shadow-xs transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:gap-1.5 sm:px-3.5 sm:py-2 sm:text-sm"
                >
                  <LogIn className="h-3.5 w-3.5 text-primary sm:h-4 sm:w-4" aria-hidden="true" />
                  <span>Log In</span>
                </button>
                <button
                  type="button"
                  onClick={() => openAuthSheet("signup")}
                  className="inline-flex min-h-9 shrink-0 whitespace-nowrap items-center gap-1 rounded-lg bg-primary px-2.5 py-1.5 text-xs font-semibold text-primary-foreground shadow-xs transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:gap-1.5 sm:px-3.5 sm:py-2 sm:text-sm"
                >
                  <UserPlus className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
                  <span>Sign Up</span>
                </button>
              </div>
            )}
          </div>
          </div>
        </div>
        {!isInPortal && (
          <nav
            aria-label="Mobile"
            className="border-t border-border/70 bg-muted/30 md:hidden"
          >
            <div className="mx-auto flex max-w-6xl items-center justify-around gap-1 px-2 py-1.5">
              {publicNavItems.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={`mobile-${item.href}`}
                    href={item.href}
                    aria-current={item.active ? "page" : undefined}
                    className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                      item.active
                        ? "border border-primary/20 bg-accent font-semibold text-accent-foreground"
                        : "font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                    }`}
                  >
                    {Icon && <Icon className="h-3.5 w-3.5" aria-hidden="true" />}
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </nav>
        )}
      </header>

      <AuthSheet
        open={sheetOpen}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onClose={closeAuthSheet}
        nextPath={nextParam}
        initialBanner={initialBanner}
      />

      <RealtimeRefreshSync userId={user?.id ?? null} userRole={user?.role ?? null} />
    </>
  );
}

