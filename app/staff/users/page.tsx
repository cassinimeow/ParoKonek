import * as React from "react";
import { AlertCircle, Users } from "lucide-react";
import { PortalShell } from "@/components/portal/portal-shell";
import { AdminRequiredNotice } from "@/components/staff/admin-required-notice";
import {
  UsersManager,
  type DirectoryUserRow,
} from "@/components/staff/users-manager";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { requireStaffPageUser } from "@/lib/supabase/staff-queries";
import { isAdminRole } from "@/lib/utils/roles";

export const dynamic = "force-dynamic";

export default async function StaffUsersPage(): Promise<React.ReactElement> {
  const user = await requireStaffPageUser("/staff/users");

  if (!isAdminRole(user.role)) {
    return (
      <PortalShell user={user} contentClassName="min-w-0 w-full flex-1 space-y-6">
        <AdminRequiredNotice
          areaName="Staff & Role Management"
          description="Promoting parish staff accounts or changing user access roles is restricted to Parish Administrators."
        />
      </PortalShell>
    );
  }

  const supabase = await createClient();
  if (!supabase) {
    return (
      <PortalShell user={user} contentClassName="min-w-0 w-full flex-1 space-y-6">
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-6 text-sm text-destructive">
          <AlertCircle className="mr-2 inline h-4 w-4" aria-hidden="true" />
          Database connection is not configured.
        </div>
      </PortalShell>
    );
  }

  const { data: profiles, error } = await supabase
    .from("profiles")
    .select("id, full_name, email, contact_number, role, created_at")
    .order("created_at", { ascending: false })
    .limit(500);

  const roleOrder: Record<DirectoryUserRow["role"], number> = {
    super_admin: 0,
    admin: 1,
    staff: 2,
    parishioner: 3,
  };

  const directoryRows: DirectoryUserRow[] = (profiles ?? [])
    .map((p) => ({
      id: p.id,
      fullName: p.full_name,
      email: p.email,
      contactNumber: p.contact_number,
      role: p.role,
      createdAt: p.created_at,
    }))
    .sort((a, b) => roleOrder[a.role] - roleOrder[b.role]);

  const serviceRoleConfigured = Boolean(createAdminClient());

  return (
    <PortalShell user={user} contentClassName="min-w-0 w-full flex-1 space-y-6">
      <div className="rounded-lg border border-border bg-card p-6">
        <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-primary">
          <Users className="h-3.5 w-3.5" aria-hidden="true" />
          Administration
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground">
          Staff &amp; User Directory
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Manage parish personnel roles, promote registered staff members, and
          safeguard access controls across ParoKonek.
        </p>
      </div>

      {error ? (
        <div className="rounded-lg border border-destructive/30 bg-destructive/10 p-6 text-sm text-destructive">
          <AlertCircle className="mr-2 inline h-4 w-4" aria-hidden="true" />
          Could not load user directory right now.
        </div>
      ) : (
        <UsersManager
          initialUsers={directoryRows}
          currentAdminId={user.id}
          currentUserRole={user.role}
          serviceRoleConfigured={serviceRoleConfigured}
        />
      )}
    </PortalShell>
  );
}
