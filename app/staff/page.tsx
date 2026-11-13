import { redirect } from "next/navigation";
import { ShieldCheck } from "lucide-react";
import { PortalShell } from "@/components/portal/portal-shell";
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
    <PortalShell
      user={user}
      showParishionerNav={false}
      contentClassName="min-w-0 flex-1 space-y-6"
    >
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
    </PortalShell>
  );
}

