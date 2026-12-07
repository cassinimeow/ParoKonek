"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Info,
  Loader2,
  Search,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";
import { PhMobileInput } from "@/components/ph-mobile-input";
import { PaginationControls } from "@/components/pagination-controls";
import { DEFAULT_PAGE_SIZE, paginateItems } from "@/lib/utils/pagination";
import {
  createStaffUserAction,
  updateUserRoleAction,
} from "@/lib/actions/admin";
import { formatManilaTimestamp } from "@/lib/utils/requests-display";
import { isAdminRole, isSuperAdminRole } from "@/lib/utils/roles";
import type { UserRole } from "@/types/database";

export interface DirectoryUserRow {
  id: string;
  fullName: string;
  email: string;
  contactNumber: string | null;
  role: UserRole;
  createdAt: string;
}

interface UsersManagerProps {
  initialUsers: DirectoryUserRow[];
  currentAdminId: string;
  currentUserRole: UserRole;
  serviceRoleConfigured: boolean;
}

const ROLE_BADGE_CLASSES: Record<UserRole, string> = {
  super_admin: "border border-gold/50 bg-gold/25 text-foreground",
  admin: "bg-primary/15 text-primary",
  staff: "bg-info/15 text-info",
  parishioner: "bg-muted text-muted-foreground",
};

const ROLE_LABELS: Record<UserRole, string> = {
  super_admin: "Super Admin",
  admin: "Administrator",
  staff: "Parish Staff",
  parishioner: "Parishioner",
};

export function UsersManager({
  initialUsers,
  currentAdminId,
  currentUserRole,
  serviceRoleConfigured,
}: UsersManagerProps): React.ReactElement {
  const isSuperAdmin = isSuperAdminRole(currentUserRole);
  const router = useRouter();
  const [isPending, startTransition] = React.useTransition();
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [roleFilter, setRoleFilter] = React.useState<"all" | UserRole>("all");
  const [search, setSearch] = React.useState("");
  const [currentPage, setCurrentPage] = React.useState(1);
  const [pendingRoles, setPendingRoles] = React.useState<
    Record<string, UserRole>
  >(() =>
    Object.fromEntries(initialUsers.map((u) => [u.id, u.role]))
  );

  React.useEffect(() => {
    setPendingRoles(
      Object.fromEntries(initialUsers.map((u) => [u.id, u.role]))
    );
  }, [initialUsers]);

  // Create Staff Account Form state
  const [showCreateForm, setShowCreateForm] = React.useState(false);
  const [fullName, setFullName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [contactNumber, setContactNumber] = React.useState("");
  const [newRole, setNewRole] = React.useState<"staff" | "admin" | "super_admin">("staff");
  const [mpin, setMpin] = React.useState("");

  const counts = React.useMemo(() => {
    let superAdmin = 0;
    let admin = 0;
    let staff = 0;
    let parishioner = 0;
    for (const u of initialUsers) {
      if (u.role === "super_admin") superAdmin += 1;
      else if (u.role === "admin") admin += 1;
      else if (u.role === "staff") staff += 1;
      else parishioner += 1;
    }
    return {
      total: initialUsers.length,
      superAdmin,
      admin,
      staff,
      parishioner,
    };
  }, [initialUsers]);

  const filteredUsers = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return initialUsers.filter((u) => {
      if (roleFilter !== "all" && u.role !== roleFilter) return false;
      if (!q) return true;
      return (
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.contactNumber ?? "").toLowerCase().includes(q)
      );
    });
  }, [initialUsers, roleFilter, search]);

  const paginated = React.useMemo(
    () => paginateItems(filteredUsers, currentPage, DEFAULT_PAGE_SIZE),
    [filteredUsers, currentPage]
  );

  React.useEffect(() => {
    if (currentPage !== paginated.currentPage) {
      setCurrentPage(paginated.currentPage);
    }
  }, [currentPage, paginated.currentPage]);

  const handleRoleUpdate = (userRow: DirectoryUserRow) => {
    const nextRole = pendingRoles[userRow.id] ?? userRow.role;
    setFeedback(null);
    setBusyId(`role-${userRow.id}`);

    startTransition(async () => {
      const result = await updateUserRoleAction({
        userId: userRow.id,
        role: nextRole,
      });
      setBusyId(null);
      setFeedback({
        type: result.success ? "success" : "error",
        text: result.message,
      });
      if (result.success) router.refresh();
    });
  };

  const handleCreateAccount = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFeedback(null);
    setBusyId("create-user");

    startTransition(async () => {
      const result = await createStaffUserAction({
        fullName,
        email,
        contactNumber,
        role: newRole,
        mpin,
      });
      setBusyId(null);
      setFeedback({
        type: result.success ? "success" : "error",
        text: result.message,
      });
      if (result.success) {
        setFullName("");
        setEmail("");
        setContactNumber("");
        setMpin("");
        setNewRole("staff");
        setShowCreateForm(false);
        router.refresh();
      }
    });
  };

  return (
    <div className="space-y-6">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg border border-border bg-card p-4">
          <p className="text-xs font-medium text-muted-foreground">
            Registered Accounts
          </p>
          <p className="mt-1 text-2xl font-bold text-foreground">
            {counts.total}
          </p>
        </div>
        <div className="rounded-lg border border-border bg-card p-4">
          <p className="text-xs font-medium text-muted-foreground">
            Super Admin &amp; Admins
          </p>
          <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-primary">
            {counts.superAdmin + counts.admin}
          </p>
        </div>
        <div className="rounded-lg border border-border bg-card p-4">
          <p className="text-xs font-medium text-muted-foreground">
            Parish Staff
          </p>
          <p className="mt-1 text-2xl font-bold text-info">{counts.staff}</p>
        </div>
        <div className="rounded-lg border border-border bg-card p-4">
          <p className="text-xs font-medium text-muted-foreground">
            Parishioners
          </p>
          <p className="mt-1 text-2xl font-bold text-foreground">
            {counts.parishioner}
          </p>
        </div>
      </div>

      {/* Feedback */}
      {feedback && (
        <div
          role="status"
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-sm font-medium ${
            feedback.type === "success"
              ? "border-success/40 bg-success/10 text-success"
              : "border-destructive/40 bg-destructive/10 text-destructive"
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Create Staff Account Section */}
      <section className="rounded-lg border border-border bg-card p-5 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <h2 className="flex items-center gap-2 text-base font-bold text-foreground">
              <UserPlus className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>Provision Parish Staff / Admin Account</span>
            </h2>
            <p className="text-xs text-muted-foreground">
              Create a ready-to-use parish staff account or promote an existing
              registered parishioner below.
            </p>
          </div>

          <button
            type="button"
            disabled={!serviceRoleConfigured}
            onClick={() => setShowCreateForm((v) => !v)}
            className="pk-press inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{showCreateForm ? "Close Form" : "New Staff Account"}</span>
          </button>
        </div>

        {!serviceRoleConfigured && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-border bg-muted/40 p-3.5 text-xs text-muted-foreground">
            <Info
              className="mt-0.5 h-4 w-4 shrink-0 text-primary"
              aria-hidden="true"
            />
            <p>
              Direct account creation requires{" "}
              <code className="rounded bg-muted px-1 py-0.5 text-foreground">
                SUPABASE_SERVICE_ROLE_KEY
              </code>{" "}
              in{" "}
              <code className="rounded bg-muted px-1 py-0.5 text-foreground">
                .env.local
              </code>
              . You can still have parish staff register through Sign Up and
              promote their role in the User Directory below.
            </p>
          </div>
        )}

        {showCreateForm && serviceRoleConfigured && (
          <form
            onSubmit={handleCreateAccount}
            className="mt-4 grid gap-4 border-t border-border pt-4 sm:grid-cols-2 lg:grid-cols-5"
          >
            <div className="space-y-1.5 lg:col-span-2">
              <label
                htmlFor="staff-fullname"
                className="text-xs font-semibold text-foreground"
              >
                Full Name <span className="text-destructive">*</span>
              </label>
              <input
                id="staff-fullname"
                name="fullName"
                type="text"
                autoComplete="name"
                required
                minLength={2}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Maria Clara Santos"
                className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>

            <div className="space-y-1.5 lg:col-span-2">
              <label
                htmlFor="staff-email"
                className="text-xs font-semibold text-foreground"
              >
                Email Address <span className="text-destructive">*</span>
              </label>
              <input
                id="staff-email"
                name="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="staff@parokonek.ph"
                className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="staff-role"
                className="text-xs font-semibold text-foreground"
              >
                Role
              </label>
              <select
                id="staff-role"
                name="role"
                value={newRole}
                onChange={(e) => {
                  const val = e.target.value;
                  setNewRole(
                    val === "super_admin"
                      ? "super_admin"
                      : val === "admin"
                        ? "admin"
                        : "staff"
                  );
                }}
                className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="staff">Parish Staff</option>
                {isSuperAdmin && <option value="admin">Administrator</option>}
                {isSuperAdmin && <option value="super_admin">Super Admin</option>}
              </select>
              {!isSuperAdmin && (
                <p className="text-xs text-muted-foreground">
                  Administrator and Super Admin accounts are managed exclusively by Super Administrators.
                </p>
              )}
            </div>

            <div className="space-y-1.5 lg:col-span-2">
              <label
                htmlFor="staff-contact"
                className="text-xs font-semibold text-foreground"
              >
                Mobile Number (Optional, PH +63)
              </label>
              <PhMobileInput
                id="staff-contact"
                name="contactNumber"
                value={contactNumber}
                onChange={setContactNumber}
                placeholder="9171234567"
                compact
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="staff-mpin"
                className="text-xs font-semibold text-foreground"
              >
                Initial 4-Digit MPIN <span className="text-destructive">*</span>
              </label>
              <input
                id="staff-mpin"
                name="mpin"
                type="password"
                autoComplete="off"
                inputMode="numeric"
                pattern="\d{4}"
                maxLength={4}
                required
                value={mpin}
                onChange={(e) =>
                  setMpin(e.target.value.replace(/\D/g, "").slice(0, 4))
                }
                placeholder="4 digits"
                className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm tracking-widest text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>

            <div className="flex items-end lg:col-span-2">
              <button
                type="submit"
                disabled={isPending}
                className="pk-press inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {isPending && busyId === "create-user" ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <UserCheck className="h-4 w-4" aria-hidden="true" />
                )}
                <span>Create Account</span>
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Filter & Search Bar */}
      <div className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
        <div
          className="flex flex-wrap gap-1.5"
          role="group"
          aria-label="Filter users by role"
        >
          {(
            [
              { id: "all", label: `All (${counts.total})` },
              { id: "super_admin", label: `Super Admin (${counts.superAdmin})` },
              { id: "admin", label: `Admin (${counts.admin})` },
              { id: "staff", label: `Staff (${counts.staff})` },
              { id: "parishioner", label: `Parishioner (${counts.parishioner})` },
            ] as const
          ).map((tab) => {
            const active = roleFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setRoleFilter(tab.id);
                  setCurrentPage(1);
                }}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                  active
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground hover:text-foreground"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <search aria-label="Search accounts" className="relative w-full sm:w-72">
          <label htmlFor="users-search" className="sr-only">
            Search accounts
          </label>
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            id="users-search"
            name="q"
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setCurrentPage(1);
            }}
            placeholder="Search name, email, or phone..."
            className="h-9 w-full rounded-lg border border-input bg-background pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
        </search>
      </div>

      {/* User Directory */}
      {filteredUsers.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-lg border border-border bg-card p-10 text-center">
          <Users className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
          <p className="text-sm font-semibold text-foreground">
            No matching accounts found
          </p>
          {(roleFilter !== "all" || search.trim().length > 0) && (
            <button
              type="button"
              onClick={() => {
                setRoleFilter("all");
                setSearch("");
                setCurrentPage(1);
              }}
              className="mt-1 inline-flex h-8 items-center rounded-lg border border-border bg-background px-3 text-xs font-semibold text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              Clear Filters
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="overflow-hidden rounded-lg border border-border bg-card">
            <div className="divide-y divide-border" data-testid="users-directory-items">
              {paginated.items.map((userRow) => {
              const isSelf = userRow.id === currentAdminId;
              const isLockedByGovernance =
                !isSuperAdmin && isAdminRole(userRow.role);
              const isRowDisabled = isSelf || isLockedByGovernance || isPending;
              const selectedRole = pendingRoles[userRow.id] ?? userRow.role;
              const isDirty = selectedRole !== userRow.role;
              const isUpdating = isPending && busyId === `role-${userRow.id}`;

              return (
                <div
                  key={userRow.id}
                  className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-sm font-bold text-foreground">
                        {userRow.fullName || "Unnamed User"}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${ROLE_BADGE_CLASSES[userRow.role]}`}
                      >
                        {ROLE_LABELS[userRow.role]}
                      </span>
                      {isSelf && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-gold/20 px-2 py-0.5 text-xs font-semibold text-foreground">
                          <ShieldCheck
                            className="h-3 w-3 text-primary"
                            aria-hidden="true"
                          />
                          You
                        </span>
                      )}
                    </div>
                    <p className="truncate text-xs text-muted-foreground">
                      {userRow.email}
                      {userRow.contactNumber
                        ? ` · ${userRow.contactNumber}`
                        : ""}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Registered {formatManilaTimestamp(userRow.createdAt)}
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <select
                      id={`user-role-${userRow.id}`}
                      name={`role-${userRow.id}`}
                      aria-label={`Change role for ${userRow.fullName || userRow.email}`}
                      title={
                        isLockedByGovernance
                          ? "Only Super Administrators can modify Administrator or Super Admin roles."
                          : undefined
                      }
                      disabled={isRowDisabled}
                      value={selectedRole}
                      onChange={(e) =>
                        setPendingRoles((prev) => ({
                          ...prev,
                          [userRow.id]: e.target.value as UserRole,
                        }))
                      }
                      className="h-9 rounded-lg border border-input bg-background px-3 text-xs font-semibold text-foreground disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <option value="parishioner">Parishioner</option>
                      <option value="staff">Parish Staff</option>
                      {(isSuperAdmin || userRow.role === "admin") && (
                        <option value="admin">Administrator</option>
                      )}
                      {(isSuperAdmin || userRow.role === "super_admin") && (
                        <option value="super_admin">Super Admin</option>
                      )}
                    </select>

                    <button
                      type="button"
                      disabled={isRowDisabled || !isDirty}
                      onClick={() => handleRoleUpdate(userRow)}
                      className="pk-press inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {isUpdating && (
                        <Loader2
                          className="h-3.5 w-3.5 animate-spin"
                          aria-hidden="true"
                        />
                      )}
                      <span>Save Role</span>
                    </button>
                  </div>
                </div>
              );
              })}
            </div>
          </div>

          <PaginationControls
            currentPage={paginated.currentPage}
            totalPages={paginated.totalPages}
            totalItems={paginated.totalItems}
            startIndex={paginated.startIndex}
            endIndex={paginated.endIndex}
            onPageChange={setCurrentPage}
            ariaLabel="User directory"
            itemLabel="accounts"
          />
        </div>
      )}
    </div>
  );
}
