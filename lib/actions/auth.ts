"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  checkLoginLockout,
  recordLoginAttempt,
} from "@/lib/supabase/login-attempts";
import { createClient } from "@/lib/supabase/server";
import {
  getCurrentVerifiedSessionId,
  markOtherSessionsRevoked,
  markSessionRevoked,
  recordOrTouchUserSession,
} from "@/lib/supabase/user-sessions";
import { extractSessionIdFromAccessToken } from "@/lib/utils/device-sessions";
import { deriveSupabasePasswordFromMpin } from "@/lib/utils/mpin";
import { getSiteBaseUrl } from "@/lib/utils/site-url";
import {
  forgotMpinRequestSchema,
  forgotMpinResetSchema,
  loginSchema,
  signUpSchema,
  verifyOtpSchema,
  type ForgotMpinRequestInput,
  type ForgotMpinResetInput,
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
  const lockout = await checkLoginLockout(normalizedEmail);
  if (lockout.locked) {
    const mins = lockout.remainingMinutes || 15;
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
    const attempt = await recordLoginAttempt(normalizedEmail, false);

    if (attempt.locked) {
      return {
        success: false,
        message:
          "You have reached 5 failed MPIN attempts. Your account is temporarily locked for 15 minutes.",
      };
    }

    const attemptsLeft = attempt.attemptsLeft;
    return {
      success: false,
      message: `Invalid email or 4-digit MPIN. (${attemptsLeft} ${
        attemptsLeft === 1 ? "attempt" : "attempts"
      } remaining before a 15-minute security cooldown.)`,
    };
  }

  // Reset failed attempt counter on successful login
  await recordLoginAttempt(normalizedEmail, true);

  await recordOrTouchUserSession({
    supabase,
    userId: data.user.id,
    sessionId: extractSessionIdFromAccessToken(data.session?.access_token),
    forceTouch: true,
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

  const siteUrl = getSiteBaseUrl();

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

  await recordOrTouchUserSession({
    supabase,
    userId: data.user.id,
    sessionId: extractSessionIdFromAccessToken(data.session?.access_token),
    forceTouch: true,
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

  const siteUrl = getSiteBaseUrl();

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

export async function requestForgotMpinOtpAction(
  rawInput: ForgotMpinRequestInput
): Promise<AuthActionResult> {
  const parsed = forgotMpinRequestSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      message:
        parsed.error.issues[0]?.message ??
        "Please enter a valid email address.",
    };
  }

  const hcaptchaSiteKey = process.env.NEXT_PUBLIC_HCAPTCHA_SITE_KEY?.trim();
  if (hcaptchaSiteKey && !parsed.data.captchaToken) {
    return {
      success: false,
      message:
        "Please complete the hCaptcha security check before requesting a verification code.",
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

  const { error } = await supabase.auth.signInWithOtp({
    email: normalizedEmail,
    options: {
      shouldCreateUser: false,
      ...(parsed.data.captchaToken
        ? { captchaToken: parsed.data.captchaToken }
        : {}),
    },
  });

  if (error) {
    const lower = error.message.toLowerCase();
    // Avoid disclosing whether an email is registered when Supabase rejects
    // unknown accounts under `shouldCreateUser: false`.
    const isUnknownAccountError =
      lower.includes("signups not allowed") ||
      lower.includes("user not found") ||
      lower.includes("not found");

    if (!isUnknownAccountError) {
      return {
        success: false,
        message:
          error.message ||
          "Unable to send a verification code right now. Please try again shortly.",
      };
    }
  }

  return {
    success: true,
    email: normalizedEmail,
    message: `If an account exists for ${normalizedEmail}, we sent a verification code. Check your inbox and spam folder, then enter the code below to set a new 4-digit MPIN.`,
  };
}

export async function resetForgottenMpinAction(
  rawInput: ForgotMpinResetInput
): Promise<AuthActionResult> {
  const parsed = forgotMpinResetSchema.safeParse(rawInput);
  if (!parsed.success) {
    return {
      success: false,
      message:
        parsed.error.issues[0]?.message ??
        "Please check your verification code and new 4-digit MPIN.",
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

  const { data: verifyData, error: otpError } = await supabase.auth.verifyOtp({
    email: normalizedEmail,
    token: parsed.data.otpCode.trim(),
    type: "email",
  });

  if (otpError || !verifyData.user) {
    return {
      success: false,
      message:
        otpError?.message ||
        "Invalid or expired verification code. Please request a new code.",
    };
  }

  const derivedPassword = deriveSupabasePasswordFromMpin(
    normalizedEmail,
    parsed.data.newMpin
  );

  const { error: updateError } = await supabase.auth.updateUser({
    password: derivedPassword,
  });

  if (updateError) {
    return {
      success: false,
      message:
        updateError.message ||
        "Could not save your new 4-digit MPIN. Please try again.",
    };
  }

  // Clear any prior failed MPIN attempt lockouts once verified by email OTP
  await recordLoginAttempt(normalizedEmail, true);

  const currentSessionId = extractSessionIdFromAccessToken(
    verifyData.session?.access_token
  );
  await recordOrTouchUserSession({
    supabase,
    userId: verifyData.user.id,
    sessionId: currentSessionId,
    forceTouch: true,
  });
  if (typeof supabase.auth.signOut === "function") {
    try {
      await supabase.auth.signOut({ scope: "others" });
    } catch {
      // Non-fatal: MPIN update succeeded
    }
  }
  await markOtherSessionsRevoked({
    supabase,
    userId: verifyData.user.id,
    keepSessionId: currentSessionId,
    reason: "mpin_reset",
  });

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", verifyData.user.id)
    .single();

  const destination =
    profile?.role === "staff" || profile?.role === "admin" ? "/staff" : "/home";

  revalidatePath("/", "layout");

  return {
    success: true,
    message: "Your 4-digit MPIN has been reset! Signing you in...",
    redirectTo: destination,
  };
}

export async function signOutAction(): Promise<void> {
  const supabase = await createClient();
  if (supabase) {
    const [
      {
        data: { user },
      },
      sessionId,
    ] = await Promise.all([
      supabase.auth.getUser(),
      getCurrentVerifiedSessionId(supabase),
    ]);

    if (user && sessionId) {
      await markSessionRevoked({
        supabase,
        userId: user.id,
        sessionId,
        reason: "user_sign_out",
      });
    }

    await supabase.auth.signOut({ scope: "local" });
  }
  revalidatePath("/", "layout");
  redirect("/");
}
