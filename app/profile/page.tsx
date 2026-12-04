import { redirect } from "next/navigation";
import { LogOut } from "lucide-react";
import { PortalShell } from "@/components/portal/portal-shell";
import { ThemeToggle } from "@/components/theme-toggle";
import {
  ActiveSessionsCard,
  type ActiveSessionItem,
} from "@/components/profile/active-sessions-card";
import { ProfileForm } from "@/components/profile/profile-form";
import { ChangeMpinForm } from "@/components/profile/change-mpin-form";
import { getCurrentHeaderUser } from "@/lib/supabase/auth-user";
import { createClient } from "@/lib/supabase/server";
import {
  getCurrentVerifiedSessionId,
  recordOrTouchUserSession,
} from "@/lib/supabase/user-sessions";
import { signOutAction } from "@/lib/actions/auth";

export const dynamic = "force-dynamic";

export default async function ProfilePage(): Promise<React.ReactElement> {
  const user = await getCurrentHeaderUser();
  if (!user) {
    redirect("/?auth=login&next=/profile");
  }

  const supabase = await createClient();
  let profile: { full_name: string | null; contact_number: string | null } | null =
    null;
  let currentSessionId: string | null = null;
  let activeSessions: ActiveSessionItem[] = [];

  if (supabase) {
    currentSessionId = await getCurrentVerifiedSessionId(supabase);

    if (currentSessionId) {
      const touchResult = await recordOrTouchUserSession({
        supabase,
        userId: user.id,
        sessionId: currentSessionId,
      });

      if (touchResult.revoked) {
        await supabase.auth.signOut({ scope: "local" });
        redirect("/?auth=login&session_revoked=1");
      }
    }

    const [profileRes, sessionsRes] = await Promise.all([
      supabase
        .from("profiles")
        .select("full_name, contact_number")
        .eq("id", user.id)
        .single(),
      supabase
        .from("user_sessions")
        .select(
          "session_id, device_label, device_type, browser_name, os_name, ip_masked, created_at, last_seen_at"
        )
        .eq("user_id", user.id)
        .is("revoked_at", null)
        .order("last_seen_at", { ascending: false })
        .limit(20),
    ]);

    profile = profileRes.data;
    const rawSessions = sessionsRes.data ?? [];
    activeSessions = rawSessions
      .map((row) => ({
        sessionId: row.session_id,
        deviceLabel: row.device_label,
        deviceType: row.device_type,
        browserName: row.browser_name,
        osName: row.os_name,
        ipMasked: row.ip_masked,
        createdAt: row.created_at,
        lastSeenAt: row.last_seen_at,
        isCurrent:
          currentSessionId !== null &&
          row.session_id.toLowerCase() === currentSessionId.toLowerCase(),
      }))
      .sort((a, b) => Number(b.isCurrent) - Number(a.isCurrent));
  }

  return (
    <PortalShell
      user={user}
      contentClassName="min-w-0 w-full flex-1 max-w-3xl mx-auto space-y-6"
    >
      <div className="space-y-1 border-b border-border pb-4">
        <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
          My Profile
        </h1>
        <p className="text-sm text-muted-foreground">
          Manage your account details, signed-in devices, and display preferences.
        </p>
      </div>

      <ProfileForm
        initialFullName={profile?.full_name ?? user.fullName}
        initialContactNumber={profile?.contact_number ?? ""}
        email={user.email}
      />

      <ChangeMpinForm email={user.email} />

      <ActiveSessionsCard
        sessions={activeSessions}
        currentSessionId={currentSessionId}
      />

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border bg-card p-6">
        <div className="space-y-1">
          <h2 className="text-sm font-bold">Appearance &amp; Session</h2>
          <p className="text-xs text-muted-foreground">
            Switch between Light and Dark mode, or sign out of your account.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <ThemeToggle showLabelOnMobile />
          <form action={signOutAction}>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg border border-destructive/40 bg-destructive/10 px-3.5 py-2 text-xs font-semibold text-destructive transition-colors hover:bg-destructive/20"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </form>
        </div>
      </div>
    </PortalShell>
  );
}
