import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { PublicHeaderUser } from "@/components/public-header";

export const getCurrentHeaderUser = cache(
  async (): Promise<PublicHeaderUser | null> => {
    const supabase = await createClient();
    if (!supabase) {
      return null;
    }

    const { data, error } = await supabase.auth.getClaims();
    const claims = data?.claims;

    if (error || !claims?.sub) {
      return null;
    }

    const userId = claims.sub;
    const { data: profile } = await supabase
      .from("profiles")
      .select("full_name, role, email")
      .eq("id", userId)
      .single();

    const userMetadata =
      claims.user_metadata && typeof claims.user_metadata === "object"
        ? (claims.user_metadata as Record<string, unknown>)
        : null;
    const fallbackName =
      typeof userMetadata?.full_name === "string"
        ? userMetadata.full_name
        : "Parishioner";
    const claimEmail = typeof claims.email === "string" ? claims.email : "";

    return {
      id: userId,
      email: profile?.email ?? claimEmail,
      fullName: profile?.full_name || fallbackName,
      role: profile?.role ?? "parishioner",
    };
  }
);

