"use client";

import * as React from "react";
import { Suspense } from "react";
import { PublicHeader, type PublicHeaderUser } from "@/components/public-header";
import { ParishionerNav } from "@/components/parishioner-nav";
import { PortalSidebar } from "@/components/portal/portal-sidebar";

const STORAGE_KEY = "parokonek_sidebar_collapsed";
const SIDEBAR_EVENT = "parokonek:sidebar-change";

function subscribeSidebarStore(callback: () => void): () => void {
  window.addEventListener("storage", callback);
  window.addEventListener(SIDEBAR_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(SIDEBAR_EVENT, callback);
  };
}

function getDesktopCollapsedSnapshot(): boolean {
  return window.localStorage.getItem(STORAGE_KEY) === "true";
}

function getDesktopCollapsedServerSnapshot(): boolean {
  return false;
}

function toggleDesktopSidebarStore(): void {
  const nextCollapsed = window.localStorage.getItem(STORAGE_KEY) !== "true";
  window.localStorage.setItem(STORAGE_KEY, String(nextCollapsed));
  window.dispatchEvent(new Event(SIDEBAR_EVENT));
}

interface PortalFrameProps {
  user: PublicHeaderUser;
  showParishionerNav: boolean;
  contentClassName: string;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

export function PortalFrame({
  user,
  showParishionerNav,
  contentClassName,
  footer,
  children,
}: PortalFrameProps): React.ReactElement {
  const isDesktopCollapsed = React.useSyncExternalStore(
    subscribeSidebarStore,
    getDesktopCollapsedSnapshot,
    getDesktopCollapsedServerSnapshot
  );
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = React.useState(false);

  const isDesktopSidebarOpen = !isDesktopCollapsed;

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <Suspense
        fallback={<div className="h-16 border-b border-border bg-card/90" />}
      >
        <PublicHeader
          user={user}
          isDesktopSidebarOpen={isDesktopSidebarOpen}
          onToggleDesktopSidebar={toggleDesktopSidebarStore}
          isMobileSidebarOpen={isMobileSidebarOpen}
          onToggleMobileSidebar={() => setIsMobileSidebarOpen((prev) => !prev)}
        />
      </Suspense>

      {showParishionerNav && <ParishionerNav role={user.role} />}

      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8 md:flex-row md:items-start">
        <PortalSidebar
          isDesktopOpen={isDesktopSidebarOpen}
          isMobileOpen={isMobileSidebarOpen}
          onCollapseDesktop={toggleDesktopSidebarStore}
          onCloseMobile={() => setIsMobileSidebarOpen(false)}
        />
        <main className={contentClassName}>{children}</main>
      </div>

      {footer}
    </div>
  );
}

