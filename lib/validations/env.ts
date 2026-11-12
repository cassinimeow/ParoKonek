import { z } from "zod";

const supabaseEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z
    .string()
    .url("NEXT_PUBLIC_SUPABASE_URL must be a valid https URL"),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z
    .string()
    .min(20, "NEXT_PUBLIC_SUPABASE_ANON_KEY must be set"),
});

export type SupabaseEnv = z.infer<typeof supabaseEnvSchema>;

export function getSupabaseEnv():
  | { configured: true; env: SupabaseEnv }
  | { configured: false; reason: string } {
  const rawUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const rawKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (
    !rawUrl ||
    !rawKey ||
    rawUrl.includes("your-project-ref") ||
    rawKey.includes("your-anon-key")
  ) {
    return {
      configured: false,
      reason:
        "Supabase credentials are not yet configured in .env.local. Copy .env.example to .env.local and add your Project URL and Anon Key.",
    };
  }

  const parsed = supabaseEnvSchema.safeParse({
    NEXT_PUBLIC_SUPABASE_URL: rawUrl,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: rawKey,
  });

  if (!parsed.success) {
    return {
      configured: false,
      reason: parsed.error.issues.map((i) => i.message).join("; "),
    };
  }

  return { configured: true, env: parsed.data };
}

