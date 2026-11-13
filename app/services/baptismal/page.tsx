import { Suspense } from "react";
import { redirect } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PublicHeader } from "@/components/public-header";
import { ParishionerNav } from "@/components/parishioner-nav";
import { BaptismalForm } from "@/components/services/baptismal-form";
import { getCurrentHeaderUser } from "@/lib/supabase/auth-user";

export default async function BaptismalServicePage(): Promise<React.ReactElement> {
  const user = await getCurrentHeaderUser();
  if (!user) {
    redirect("/?auth=login&next=/services/baptismal");
  }

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <Suspense fallback={<div className="h-16 border-b border-border bg-card/90" />}>
        <PublicHeader user={user} />
      </Suspense>
      <ParishionerNav />

      <main className="mx-auto w-full max-w-3xl flex-1 space-y-6 px-4 py-8 sm:px-6 sm:py-10">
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
      </main>
    </div>
  );
}

