import { Suspense } from "react";
import { redirect } from "next/navigation";
import { LogOut } from "lucide-react";
import { PublicHeader } from "@/components/public-header";
import { ParishionerNav } from "@/components/parishioner-nav";
import { ThemeToggle } from "@/components/theme-toggle";
import { ProfileForm } from "@/components/profile/profile-form";
import { ChangeMpinForm } from "@/components/profile/change-mpin-form";
import { getCurrentHeaderUser } from "@/lib/supabase/auth-user";
import { createClient } from "@/lib/supabase/server";
import { signOutAction } from "@/lib/actions/auth";

export default async function ProfilePage(): Promise<React.ReactElement> {
  const user = await getCurrentHeaderUser();
  if (!user) {
    redirect("/?auth=login&next=/profile");
  }

  const supabase = await createClient();
  const { data: profile } = supabase
    ? await supabase
        .from("profiles")
        .select("full_name, contact_number")
        .eq("id", user.id)
        .single()
    : { data: null };

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <Suspense fallback={<div className="h-16 border-b border-border bg-card/90" />}>
        <PublicHeader user={user} />
      </Suspense>
      <ParishionerNav />

      <main className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-4 py-8 sm:px-6 sm:py-10">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight">My Profile</h1>
          <p className="text-sm text-muted-foreground">
            Manage your account details and display preferences.
          </p>
        </div>

        <ProfileForm
          initialFullName={profile?.full_name ?? user.fullName}
          initialContactNumber={profile?.contact_number ?? ""}
          email={user.email}
        />

        <ChangeMpinForm email={user.email} />

        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-card p-6 shadow-xs">
          <div className="space-y-1">
            <h2 className="text-sm font-bold">Appearance &amp; Session</h2>
            <p className="text-xs text-muted-foreground">
              Switch between Light and Dark mode, or sign out of your account.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <ThemeToggle />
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
      </main>
    </div>
  );
}

