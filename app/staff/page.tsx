import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { PublicHeader } from "@/components/public-header";
import { getCurrentHeaderUser } from "@/lib/supabase/auth-user";
import { PARISH_INFO } from "@/lib/constants/parish";

export default async function StaffPortalPage(): Promise<React.ReactElement> {
  const user = await getCurrentHeaderUser();

  if (!user) {
    redirect("/?auth=login&next=/staff");
  }

  if (user.role !== "staff" && user.role !== "admin") {
    redirect("/home");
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
        <section className="rounded-xl border border-border bg-card p-6 shadow-xs space-y-3">
          <div className="inline-flex items-center gap-2 rounded-full bg-gold px-3 py-1 text-xs font-semibold text-gold-foreground">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="capitalize">{user.role} Workspace</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight">
            Magandang araw, {user.fullName}!
          </h1>
          <p className="text-sm text-muted-foreground">
            You are signed in to the {PARISH_INFO.name} Staff &amp; Admin Portal.
          </p>
        </section>
      </main>
    </div>
  );
}

