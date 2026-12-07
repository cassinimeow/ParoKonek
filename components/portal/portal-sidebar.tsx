"use client";

import * as React from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { Accessibility, Monitor, X } from "lucide-react";
import {
  ADMIN_ONLY_NAV_ITEMS,
  PARISHIONER_NAV_ITEMS,
  STAFF_NAV_ITEMS,
  getParishPageLinks,
  isAdminRole,
  isStaffOrAdminRole,
} from "@/components/portal/portal-nav-items";
import { PARISH_INFO } from "@/lib/constants/parish";
import type { UserRole } from "@/types/database";

interface PortalSidebarProps {
  userRole?: UserRole | null;
  isOpen: boolean;
  onClose: () => void;
}

export function PortalSidebar({
  userRole,
  isOpen,
  onClose,
}: PortalSidebarProps): React.ReactElement {
  const pathname = usePathname();
  const drawerRef = React.useRef<HTMLElement>(null);
  const closeButtonRef = React.useRef<HTMLButtonElement>(null);
  const previousFocusRef = React.useRef<HTMLElement | null>(null);
  const wasOpenRef = React.useRef(false);

  React.useEffect(() => {
    if (isOpen) {
      if (!wasOpenRef.current) {
        previousFocusRef.current =
          document.activeElement instanceof HTMLElement
            ? document.activeElement
            : null;
        closeButtonRef.current?.focus({ preventScroll: true });
      }
      wasOpenRef.current = true;
    } else if (wasOpenRef.current) {
      wasOpenRef.current = false;
      const previous = previousFocusRef.current;
      previousFocusRef.current = null;
      if (previous && previous.isConnected) {
        previous.focus();
      }
    }
  }, [isOpen]);

  React.useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
        return;
      }
      if (event.key === "Tab" && drawerRef.current) {
        const focusables = Array.from(
          drawerRef.current.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, onClose]);

  const isStaffOrAdmin = isStaffOrAdminRole(userRole);
  const isAdmin = isAdminRole(userRole);
  const parishPageLinks = getParishPageLinks(userRole);

  return (
    <div
      className={`fixed inset-0 z-50 flex justify-start print:hidden ${
        isOpen
          ? "pointer-events-auto visible"
          : "pointer-events-none invisible transition-[visibility] delay-200 duration-0"
      }`}
      role="dialog"
      aria-modal="true"
      aria-hidden={!isOpen}
      aria-labelledby="portal-drawer-title"
    >
      {/* Backdrop overlay */}
      <div
        className={`fixed inset-0 bg-foreground/40 backdrop-blur-xs transition-opacity ${
          isOpen ? "duration-200 opacity-100" : "duration-150 opacity-0"
        }`}
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Slide-in left drawer */}
      <aside
        ref={drawerRef}
        aria-label="Portal drawer"
        className={`relative z-10 flex h-full w-full max-w-xs flex-col overflow-y-auto border-r border-border bg-card text-card-foreground shadow-2xl transition-transform ${
          isOpen
            ? "duration-250 ease-[cubic-bezier(0.16,1,0.3,1)] translate-x-0"
            : "duration-150 ease-out -translate-x-full"
        }`}
      >
        {/* Drawer Header */}
        <div className="sticky top-0 z-20 flex items-center justify-between border-b border-border bg-card/95 px-5 py-4 backdrop-blur-sm">
          <div className="flex items-center gap-2.5">
            <Image
              src="/parokonek-logo.jpg"
              alt="ParoKonek Logo"
              width={36}
              height={36}
              className="h-9 w-9 rounded-md border border-border bg-white object-cover"
            />
            <div>
              <h2
                id="portal-drawer-title"
                className="font-display text-base font-bold tracking-tight text-primary"
              >
                {PARISH_INFO.systemName} Menu
              </h2>
              <p className="text-xs text-muted-foreground">
                {PARISH_INFO.name}
              </p>
            </div>
          </div>

          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Close navigation menu"
            className="rounded-lg border border-border bg-background p-2 text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 space-y-5 p-4">
          <section className="space-y-1.5">
            <p className="px-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Parish Pages
            </p>
            <nav
              aria-label="Parish public"
              className="flex flex-col gap-1"
            >
              {parishPageLinks.map((item) => {
                const isActive = item.matchPrefix
                  ? pathname.startsWith(item.matchPrefix)
                  : pathname === "/";
                const Icon = item.icon;

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={onClose}
                    aria-current={isActive ? "page" : undefined}
                    className={`inline-flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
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
          </section>

          {!isStaffOrAdmin && (
            <section className="space-y-1.5 border-t border-border pt-4">
              <p className="px-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Parishioner Portal
              </p>
              <nav
                aria-label="Parishioner portal"
                className="flex flex-col gap-1"
              >
                {PARISHIONER_NAV_ITEMS.map((item) => {
                  const isActive = item.exact
                    ? pathname === item.href
                    : pathname === item.href ||
                      pathname.startsWith(`${item.href}/`);
                  const Icon = item.icon;

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={onClose}
                      aria-current={isActive ? "page" : undefined}
                      className={`inline-flex items-center gap-2.5 rounded-md px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                        isActive
                          ? "bg-primary font-semibold text-primary-foreground"
                          : "text-muted-foreground hover:bg-muted hover:text-foreground"
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </nav>
            </section>
          )}

          {isStaffOrAdmin && (
            <section className="space-y-1.5 border-t border-border pt-4">
              <p className="px-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Staff Workspace
              </p>
              <nav
                aria-label="Staff workspace"
                className="flex flex-col gap-1"
              >
                {STAFF_NAV_ITEMS.map((item) => {
                  const isActive = item.exact
                    ? pathname === item.href
                    : pathname === item.href ||
                      pathname.startsWith(`${item.href}/`);
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={onClose}
                      aria-current={isActive ? "page" : undefined}
                      className={`inline-flex items-center gap-2.5 rounded-md px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                        isActive
                          ? "bg-primary font-semibold text-primary-foreground"
                          : "text-muted-foreground hover:bg-muted hover:text-foreground"
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
                <Link
                  href="/queue-display"
                  onClick={onClose}
                  aria-current={
                    pathname.startsWith("/queue-display") ? "page" : undefined
                  }
                  className="inline-flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <Monitor className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>TV Queue Display</span>
                </Link>
                <Link
                  href="/walk-in"
                  onClick={onClose}
                  aria-current={
                    pathname.startsWith("/walk-in") ? "page" : undefined
                  }
                  className="inline-flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  <Accessibility
                    className="h-4 w-4 shrink-0"
                    aria-hidden="true"
                  />
                  <span>Walk-In Kiosk</span>
                </Link>
              </nav>
            </section>
          )}

          {isAdmin && (
            <section className="space-y-1.5 border-t border-border pt-4">
              <p className="px-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Administration
              </p>
              <nav
                aria-label="Administrator tools"
                className="flex flex-col gap-1"
              >
                {ADMIN_ONLY_NAV_ITEMS.map((item) => {
                  const isActive = item.exact
                    ? pathname === item.href
                    : pathname === item.href ||
                      pathname.startsWith(`${item.href}/`);
                  const Icon = item.icon;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={onClose}
                      aria-current={isActive ? "page" : undefined}
                      className={`inline-flex items-center gap-2.5 rounded-md px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                        isActive
                          ? "bg-primary font-semibold text-primary-foreground"
                          : "text-muted-foreground hover:bg-muted hover:text-foreground"
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </nav>
            </section>
          )}
        </div>
      </aside>
    </div>
  );
}
