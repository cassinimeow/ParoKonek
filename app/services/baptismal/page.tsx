import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PortalShell } from "@/components/portal/portal-shell";
import { BaptismalForm } from "@/components/services/baptismal-form";
import { getCurrentHeaderUser } from "@/lib/supabase/auth-user";

export default async function BaptismalServicePage(): Promise<React.ReactElement> {
  const user = await getCurrentHeaderUser();
  if (!user) {
    redirect("/?auth=login&next=/services/baptismal");
  }

  return (
    <PortalShell user={user} contentClassName="min-w-0 w-full flex-1 max-w-3xl mx-auto space-y-6">
      <div className="space-y-2">
        <Link
          href="/services"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to Services</span>
        </Link>
        <h1 className="text-2xl font-bold tracking-tight">
          Baptismal Certificate Request
        </h1>
        <p className="text-sm text-muted-foreground">
          Released at least 3 working days after staff approval. Fees are settled at the parish office upon claiming.
        </p>
      </div>

      <BaptismalForm />
    </PortalShell>
  );
}

