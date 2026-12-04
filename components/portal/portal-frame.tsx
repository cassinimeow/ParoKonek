"use client";

import * as React from "react";
import { Suspense } from "react";
import { usePathname } from "next/navigation";
import { PublicHeader, type PublicHeaderUser } from "@/components/public-header";
import { ParishionerNav } from "@/components/parishioner-nav";
import { PortalSidebar } from "@/components/portal/portal-sidebar";
import { SiteFooter } from "@/components/site-footer";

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
  const pathname = usePathname();
  const [isSidebarOpen, setIsSidebarOpen] = React.useState(false);

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <Suspense
        fallback={<div className="sticky top-0 z-40 h-16 border-b border-border bg-card print:hidden" />}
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
        <main
          id="main-content"
          tabIndex={-1}
          className="relative z-0 flex min-w-0 w-full flex-1 flex-col focus:outline-none"
        >
          <div key={pathname} className={`pk-page-settle ${contentClassName}`}>
            {children}
          </div>
        </main>
      </div>

      {footer ?? <SiteFooter />}
    </div>
  );
}
