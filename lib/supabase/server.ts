import { cache } from "react";
import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import type { Database } from "@/types/database";
import { getSupabaseEnv } from "@/lib/validations/env";

export const createClient = cache(
  async (): Promise<SupabaseClient<Database> | null> => {
    const status = getSupabaseEnv();
    if (!status.configured) {
      return null;
    }

    const cookieStore = await cookies();

    return createServerClient<Database>(
      status.env.NEXT_PUBLIC_SUPABASE_URL,
      status.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      {
        cookies: {
          getAll() {
            return cookieStore.getAll();
          },
          setAll(cookiesToSet) {
            try {
              cookiesToSet.forEach(({ name, value, options }) => {
                cookieStore.set(name, value, options);
              });
            } catch {
              // Called from a Server Component; session refresh is handled in middleware.
            }
          },
        },
      }
    );
  }
);

