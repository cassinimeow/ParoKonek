"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { getHeaderPortalNavItems } from "@/components/portal/portal-nav-items";
import type { UserRole } from "@/types/database";

export function ParishionerNav({
  role,
}: {
  role?: UserRole | null;
}): React.ReactElement {
  const pathname = usePathname();
  const navItems = getHeaderPortalNavItems(role).slice(0, 4);

  return (
    <nav
      aria-label="Portal mobile"
      className="border-b border-border bg-muted/40 md:hidden print:hidden"
    >
      <div className="mx-auto grid max-w-6xl grid-cols-4 gap-1 px-2 py-1.5 sm:flex sm:flex-wrap sm:items-center sm:justify-start sm:gap-2 sm:px-6">
        {navItems.map((item) => {
          const isActive = item.exact
            ? pathname === item.href
            : pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive ? "page" : undefined}
              className={`inline-flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-md px-1 py-1.5 text-center text-xs font-semibold leading-tight transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:min-h-10 sm:flex-row sm:gap-2 sm:px-3.5 sm:py-2 sm:text-sm ${
                isActive
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-card hover:text-foreground"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="max-w-full whitespace-nowrap">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

