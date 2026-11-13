"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { getPortalNavItems } from "@/components/portal/portal-nav-items";
import type { UserRole } from "@/types/database";

export function ParishionerNav({
  role,
}: {
  role?: UserRole | null;
}): React.ReactElement {
  const pathname = usePathname();
  const navItems = getPortalNavItems(role);

  return (
    <nav
      aria-label="Portal mobile navigation"
      className="border-b border-border bg-muted/40 md:hidden print:hidden"
    >
      <div className="mx-auto flex max-w-6xl items-center gap-1 overflow-x-auto px-4 py-2 sm:px-6">
        {navItems.map((item) => {
          const isActive = item.exact
            ? pathname === item.href
            : pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                isActive
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:bg-card hover:text-foreground"
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

