"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, FilePlus2, Ticket, User } from "lucide-react";

const NAV_ITEMS = [
  { href: "/home", label: "Dashboard", icon: Home },
  { href: "/services", label: "Services", icon: FilePlus2 },
  { href: "/ticket", label: "My Ticket", icon: Ticket },
  { href: "/profile", label: "Profile", icon: User },
] as const;

export function ParishionerNav(): React.ReactElement {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Parishioner portal navigation"
      className="border-b border-border bg-muted/40"
    >
      <div className="mx-auto flex max-w-5xl items-center gap-1 overflow-x-auto px-4 py-2 sm:px-6">
        {NAV_ITEMS.map((item) => {
          const isActive =
            pathname === item.href || pathname.startsWith(`${item.href}/`);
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

