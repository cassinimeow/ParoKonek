import { Suspense } from "react";
import { redirect } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, User, Mail, ShieldCheck, Megaphone } from "lucide-react";
import { PublicHeader } from "@/components/public-header";
import { getCurrentHeaderUser } from "@/lib/supabase/auth-user";
import { PARISH_INFO } from "@/lib/constants/parish";

export default async function ParishionerHomePage({
  searchParams,
}: {
  searchParams: Promise<{ verified?: string }>;
}): Promise<React.ReactElement> {
  const [user, params] = await Promise.all([
    getCurrentHeaderUser(),
    searchParams,
  ]);

  if (!user) {
    redirect("/?auth=login&next=/home");
  }

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <Suspense
        fallback={
          <div className="h-16 border-b border-border bg-card/90" />
        }
      >
        <PublicHeader user={user} />
      </Suspense>

      <main className="mx-auto w-full max-w-5xl flex-1 space-y-6 px-4 py-8 sm:px-6 sm:py-12">
        {params.verified === "1" && (
          <div className="flex items-start gap-3 rounded-xl border border-success/40 bg-success/10 p-4 text-sm text-foreground">
            <CheckCircle2
              className="mt-0.5 h-5 w-5 shrink-0 text-success"
              aria-hidden="true"
            />
            <div>
              <p className="font-semibold">Email Verified Successfully!</p>
              <p className="text-xs text-muted-foreground">
                Your {PARISH_INFO.systemName} account is now verified and active.
              </p>
            </div>
          </div>
        )}

        <section className="rounded-xl border border-border bg-card p-6 shadow-xs space-y-4">
          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">
              Parishioner Portal
            </p>
            <h1 className="text-2xl font-bold tracking-tight">
              Magandang araw, {user.fullName}!
            </h1>
            <p className="text-sm text-muted-foreground">
              You are signed in to {PARISH_INFO.systemName} ({PARISH_INFO.name}
              ).
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-3 pt-2">
            <div className="rounded-lg border border-border bg-muted/50 p-4 space-y-1">
              <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
                <User className="h-4 w-4 text-primary" aria-hidden="true" />
                <span>Account Name</span>
              </div>
              <p className="text-sm font-semibold text-foreground">
                {user.fullName}
              </p>
            </div>

            <div className="rounded-lg border border-border bg-muted/50 p-4 space-y-1">
              <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
                <Mail className="h-4 w-4 text-primary" aria-hidden="true" />
                <span>Verified Email</span>
              </div>
              <p className="truncate text-sm font-semibold text-foreground">
                {user.email}
              </p>
            </div>

            <div className="rounded-lg border border-border bg-muted/50 p-4 space-y-1">
              <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
                <ShieldCheck
                  className="h-4 w-4 text-success"
                  aria-hidden="true"
                />
                <span>Role</span>
              </div>
              <p className="text-sm font-semibold capitalize text-foreground">
                {user.role}
              </p>
            </div>
          </div>

          <div className="border-t border-border pt-4 flex flex-wrap items-center gap-3">
            <Link
              href="/announcements"
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-4 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <Megaphone className="h-4 w-4 text-primary" aria-hidden="true" />
              <span>View Public Announcements</span>
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}

