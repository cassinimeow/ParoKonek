"use client";

import * as React from "react";
import { Suspense } from "react";
import { PublicHeader, type PublicHeaderUser } from "@/components/public-header";
import { ParishionerNav } from "@/components/parishioner-nav";
import { PortalSidebar } from "@/components/portal/portal-sidebar";
import { PARISH_INFO } from "@/lib/constants/parish";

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
  const [isSidebarOpen, setIsSidebarOpen] = React.useState(false);

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <Suspense
        fallback={<div className="h-16 border-b border-border bg-card/90" />}
      >
        <PublicHeader
          user={user}
          isSidebarOpen={isSidebarOpen}
          onToggleSidebar={() => setIsSidebarOpen((prev) => !prev)}
        />
      </Suspense>

      {showParishionerNav && <ParishionerNav role={user.role} />}

      <PortalSidebar
        userRole={user.role}
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
      />

      <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 py-6 sm:px-6 sm:py-8">
        <main className={contentClassName}>{children}</main>
      </div>

      {footer ?? (
        <footer className="border-t border-border bg-card py-5 text-xs text-muted-foreground print:hidden">
          <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 sm:flex-row sm:px-6">
            <p>
              <strong>{PARISH_INFO.systemName}</strong> — {PARISH_INFO.name}
            </p>
            <p>Aligned with RA 10173 (Data Privacy Act of 2012) · PUP Manila</p>
          </div>
        </footer>
      )}
    </div>
  );
}
