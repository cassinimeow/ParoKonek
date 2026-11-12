"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  loginSchema,
  signUpSchema,
  verifyOtpSchema,
  type LoginInput,
  type SignUpInput,
  type VerifyOtpInput,
} from "@/lib/validations/auth";

export interface AuthActionResult {
  success: boolean;
  message: string;
  redirectTo?: string;
  requiresEmailVerification?: boolean;
  email?: string;
}

/**
 * Expands the user's 4-digit MPIN + normalized email into a deterministic
 * 24-character credential so Supabase Auth's 6+ character password rule is
 * satisfied transparently while the user only enters a 4-digit MPIN.
 */
function deriveSupabasePasswordFromMpin(email: string, mpin: string): string {
  const normalizedEmail = email.trim().toLowerCase();
  const digest = createHash("sha256")
    .update(`parokonek-mpin-v1:${normalizedEmail}:${mpin.trim()}`)
    .digest("hex")
    .slice(0, 16);
  return `PK#${mpin.trim()}!${digest}`;
}

interface LockoutCheckResponse {
  locked?: boolean;
  remaining_minutes?: number;
  failed_count?: number;
  attempts_left?: number;
}

export async function loginAction(
  rawInput: LoginInput
): Promise<AuthActionResult> {
  const parsed = loginSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Invalid login details.",
    };
  }

  const hcaptchaSiteKey = process.env.NEXT_PUBLIC_HCAPTCHA_SITE_KEY?.trim();
  if (hcaptchaSiteKey && !parsed.data.captchaToken) {
    return {
      success: false,
      message: "Please complete the hCaptcha security check before logging in.",
    };
  }

  const supabase = await createClient();
  if (!supabase) {
    return {
      success: false,
      message: "Database connection is not configured.",
    };
  }

  const normalizedEmail = parsed.data.email.trim().toLowerCase();

  // 1. Check 5-attempt / 15-minute brute-force lockout in the database
  const { data: lockoutRaw } = await supabase.rpc("check_login_lockout", {
    p_email: normalizedEmail,
  });

  const lockout = (lockoutRaw ?? {}) as LockoutCheckResponse;
  if (lockout.locked) {
    const mins = lockout.remaining_minutes ?? 15;
    return {
      success: false,
      message: `Too many failed MPIN attempts. For your security, login for this account is locked for ${mins} more ${
        mins === 1 ? "minute" : "minutes"
      }.`,
    };
  }

  // 2. Attempt sign-in with derived MPIN credential
  const derivedPassword = deriveSupabasePasswordFromMpin(
    normalizedEmail,
    parsed.data.mpin
  );

  const { data, error } = await supabase.auth.signInWithPassword({
    email: normalizedEmail,
    password: derivedPassword,
    options: parsed.data.captchaToken
      ? { captchaToken: parsed.data.captchaToken }
      : undefined,
  });

  if (error || !data.user) {
    const isUnconfirmed =
      error?.message?.toLowerCase().includes("email not confirmed") ?? false;

    if (isUnconfirmed) {
      return {
        success: false,
        requiresEmailVerification: true,
        email: normalizedEmail,
        message:
          "Please verify your email address first. Check your inbox for the verification link from ParoKonek.",
      };
    }

    // Record failed MPIN attempt
    const { data: attemptRaw } = await supabase.rpc("record_login_attempt", {
      p_email: normalizedEmail,
      p_success: false,
    });
    const attempt = (attemptRaw ?? {}) as LockoutCheckResponse;

    if (attempt.locked) {
      return {
        success: false,
        message:
          "You have reached 5 failed MPIN attempts. Your account is temporarily locked for 15 minutes.",
      };
    }

    const attemptsLeft = attempt.attempts_left ?? 4;
    return {
      success: false,
      message: `Invalid email or 4-digit MPIN. (${attemptsLeft} ${
        attemptsLeft === 1 ? "attempt" : "attempts"
      } remaining before a 15-minute security cooldown.)`,
    };
  }

  // Reset failed attempt counter on successful login
  await supabase.rpc("record_login_attempt", {
    p_email: normalizedEmail,
    p_success: true,
  });

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", data.user.id)
    .single();

  const destination =
    profile?.role === "staff" || profile?.role === "admin" ? "/staff" : "/home";

  revalidatePath("/", "layout");

  return {
    success: true,
    message: "Magandang araw! You are now signed in.",
    redirectTo: destination,
  };
}

export async function signUpAction(
  rawInput: SignUpInput
): Promise<AuthActionResult> {
  const parsed = signUpSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      message:
        parsed.error.issues[0]?.message ?? "Please check your sign-up details.",
    };
  }

  const hcaptchaSiteKey = process.env.NEXT_PUBLIC_HCAPTCHA_SITE_KEY?.trim();
  if (hcaptchaSiteKey && !parsed.data.captchaToken) {
    return {
      success: false,
      message: "Please complete the hCaptcha security check before signing up.",
    };
  }

  const supabase = await createClient();
  if (!supabase) {
    return {
      success: false,
      message: "Database connection is not configured.",
    };
  }

  const siteUrl =
    process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ||
    "http://localhost:3000";

  const normalizedEmail = parsed.data.email.trim().toLowerCase();
  const derivedPassword = deriveSupabasePasswordFromMpin(
    normalizedEmail,
    parsed.data.mpin
  );

  const { data, error } = await supabase.auth.signUp({
    email: normalizedEmail,
    password: derivedPassword,
    options: {
      emailRedirectTo: `${siteUrl}/auth/callback`,
      data: {
        full_name: parsed.data.fullName,
        contact_number: parsed.data.contactNumber || null,
      },
      ...(parsed.data.captchaToken
        ? { captchaToken: parsed.data.captchaToken }
        : {}),
    },
  });

  if (error) {
    return {
      success: false,
      message: error.message,
    };
  }

  if (
    data.user &&
    Array.isArray(data.user.identities) &&
    data.user.identities.length === 0
  ) {
    return {
      success: false,
      message:
        "An account with this email address already exists. Please log in with your 4-digit MPIN instead.",
    };
  }

  revalidatePath("/", "layout");

  if (data.session) {
    return {
      success: true,
      message: "Account created! Redirecting to your parishioner portal...",
      redirectTo: "/home",
    };
  }

  return {
    success: true,
    requiresEmailVerification: true,
    email: normalizedEmail,
    message:
      "Registration submitted! We sent a 6-digit OTP code to your email address. Enter it below to verify your account.",
  };
}

export async function verifySignUpOtpAction(
  rawInput: VerifyOtpInput
): Promise<AuthActionResult> {
  const parsed = verifyOtpSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message ?? "Invalid 6-digit OTP code.",
    };
  }

  const supabase = await createClient();
  if (!supabase) {
    return {
      success: false,
      message: "Database connection is not configured.",
    };
  }

  const normalizedEmail = parsed.data.email.trim().toLowerCase();

  const { data, error } = await supabase.auth.verifyOtp({
    email: normalizedEmail,
    token: parsed.data.token.trim(),
    type: "signup",
  });

  if (error || !data.user) {
    return {
      success: false,
      message:
        error?.message ||
        "Invalid or expired 6-digit OTP code. Please try again or resend a new code.",
    };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", data.user.id)
    .single();

  const destination =
    profile?.role === "staff" || profile?.role === "admin" ? "/staff" : "/home";

  revalidatePath("/", "layout");

  return {
    success: true,
    message: "Email verified! Welcome to ParoKonek.",
    redirectTo: `${destination}?verified=1`,
  };
}

export async function resendVerificationEmailAction(
  email: string
): Promise<AuthActionResult> {
  const trimmed = email.trim().toLowerCase();
  if (!trimmed) {
    return {
      success: false,
      message: "Please provide a valid email address.",
    };
  }

  const supabase = await createClient();
  if (!supabase) {
    return {
      success: false,
      message: "Database connection is not configured.",
    };
  }

  const siteUrl =
    process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ||
    "http://localhost:3000";

  const { error } = await supabase.auth.resend({
    type: "signup",
    email: trimmed,
    options: {
      emailRedirectTo: `${siteUrl}/auth/callback`,
    },
  });

  if (error) {
    return {
      success: false,
      message: error.message,
    };
  }

  return {
    success: true,
    message: `Verification email resent to ${trimmed}. Please check your inbox and spam folder.`,
  };
}

export async function signOutAction(): Promise<void> {
  const supabase = await createClient();
  if (supabase) {
    await supabase.auth.signOut();
  }
  revalidatePath("/", "layout");
  redirect("/");
}
