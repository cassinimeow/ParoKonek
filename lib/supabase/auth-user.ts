import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { PublicHeaderUser } from "@/components/public-header";

export const getCurrentHeaderUser = cache(
  async (): Promise<PublicHeaderUser | null> => {
    const supabase = await createClient();
    if (!supabase) {
      return null;
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return null;
    }

    const { data: profile } = await supabase
      .from("profiles")
      .select("full_name, role, email")
      .eq("id", user.id)
      .single();

    return {
      id: user.id,
      email: profile?.email ?? user.email ?? "",
      fullName:
        profile?.full_name ||
        (typeof user.user_metadata?.full_name === "string"
          ? user.user_metadata.full_name
          : "Parishioner"),
      role: profile?.role ?? "parishioner",
    };
  }
);

