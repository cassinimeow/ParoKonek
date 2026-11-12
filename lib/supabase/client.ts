import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { getSupabaseEnv } from "@/lib/validations/env";

export function createClient(): SupabaseClient<Database> {
  const status = getSupabaseEnv();
  if (!status.configured) {
    throw new Error(status.reason);
  }

  return createBrowserClient<Database>(
    status.env.NEXT_PUBLIC_SUPABASE_URL,
    status.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
}

