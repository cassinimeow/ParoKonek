"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  loginSchema,
  signUpSchema,
  type LoginInput,
  type SignUpInput,
} from "@/lib/validations/auth";

export interface AuthActionResult {
  success: boolean;
  message: string;
  redirectTo?: string;
  requiresEmailVerification?: boolean;
  email?: string;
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

  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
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
        email: parsed.data.email,
        message:
          "Please verify your email address first. Check your inbox for the verification link from ParoKonek.",
      };
    }

    return {
      success: false,
      message:
        error?.message ||
        "Invalid email or password. Please check your credentials and try again.",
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

  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      emailRedirectTo: `${siteUrl}/auth/callback`,
      data: {
        full_name: parsed.data.fullName,
        contact_number: parsed.data.contactNumber,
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

  // Supabase obfuscates duplicate signups when email confirmation is enabled
  // by returning a user with an empty identities array.
  if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    return {
      success: false,
      message:
        "An account with this email address already exists. Please log in instead.",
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
    email: parsed.data.email,
    message:
      "Registration submitted! We sent a verification link to your email address. Please verify your email before submitting a service request.",
  };
}

export async function resendVerificationEmailAction(
  email: string
): Promise<AuthActionResult> {
  const trimmed = email.trim();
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

