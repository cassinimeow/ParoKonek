"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { notifyAccountLockedSecurityAlert } from "@/lib/email/resend";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  checkIpLoginLimit,
  checkLoginLockout,
  recordIpLoginFailure,
  recordLoginAttempt,
} from "@/lib/supabase/login-attempts";
import { createClient } from "@/lib/supabase/server";
import {
  getCurrentVerifiedSessionId,
  markOtherSessionsRevoked,
  markSessionRevoked,
  readRequestDeviceContext,
  recordOrTouchUserSession,
} from "@/lib/supabase/user-sessions";
import { extractSessionIdFromAccessToken } from "@/lib/utils/device-sessions";
import {
  deriveLegacySupabasePasswordFromMpin,
  deriveSupabasePasswordFromMpin,
  hashClientIp,
  isMpinPepperConfigured,
} from "@/lib/utils/mpin";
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
  const headerStore = await headers().catch(() => null);
  const rawForwardedIp =
    headerStore?.get("x-forwarded-for") ?? headerStore?.get("x-real-ip") ?? null;
  const ipHash = hashClientIp(rawForwardedIp);

  // 1. Check IP rate limit & progressive per-account MPIN lockout in the database
  const [ipLimit, lockout] = await Promise.all([
    checkIpLoginLimit(ipHash),
    checkLoginLockout(normalizedEmail),
  ]);

  if (ipLimit.serviceUnavailable || lockout.serviceUnavailable) {
    return {
      success: false,
      message:
        "Security verification is temporarily unavailable. Please try again in a few moments.",
    };
  }

  if (ipLimit.limited) {
    const mins = ipLimit.remainingMinutes || 15;
    return {
      success: false,
      message: `Too many failed sign-in attempts from this network. Please wait ${mins} more ${
        mins === 1 ? "minute" : "minutes"
      } before trying again.`,
    };
  }

  if (lockout.requiresOtpReset) {
    return {
      success: false,
      message:
        "This account has been locked after 15 failed MPIN attempts. Please click 'Forgot MPIN?' below to verify via email OTP and set a new 4-digit MPIN.",
    };
  }

  if (lockout.locked) {
    const mins = lockout.remainingMinutes || 15;
    return {
      success: false,
      message: `Too many failed MPIN attempts. For your security, login for this account is locked for ${mins} more ${
        mins === 1 ? "minute" : "minutes"
      }.`,
    };
  }

  // 2. Determine whether this account uses HMAC-peppered (v2) or legacy SHA-256 (v1)
  const adminClient = createAdminClient();
  const pepperEnabled = isMpinPepperConfigured();
  let targetProfile: {
    id: string;
    full_name: string;
    role: string;
    mpin_peppered: boolean;
  } | null = null;

  if (adminClient) {
    const { data: lookupProfile } = await adminClient
      .from("profiles")
      .select("id, full_name, role, mpin_peppered")
      .ilike("email", normalizedEmail)
      .maybeSingle();
    targetProfile = lookupProfile ?? null;
  }

  const useLegacyDerived =
    !pepperEnabled || (targetProfile !== null && !targetProfile.mpin_peppered);

  const derivedPassword = useLegacyDerived
    ? deriveLegacySupabasePasswordFromMpin(normalizedEmail, parsed.data.mpin)
    : deriveSupabasePasswordFromMpin(normalizedEmail, parsed.data.mpin);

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

    // Record failed MPIN attempt against both account & hashed caller IP
    const [attempt] = await Promise.all([
      recordLoginAttempt(normalizedEmail, false),
      recordIpLoginFailure(ipHash),
    ]);

    if (attempt.justLocked && targetProfile && adminClient) {
      const deviceContext = await readRequestDeviceContext();
      void Promise.allSettled([
        notifyAccountLockedSecurityAlert({
          to: normalizedEmail,
          fullName: targetProfile.full_name || "Parishioner",
          lockoutTier: attempt.lockoutTier,
          requiresOtpReset: attempt.requiresOtpReset,
          remainingMinutes: attempt.remainingMinutes || 15,
          deviceLabel: deviceContext.deviceLabel,
          ipMasked: deviceContext.ipMasked,
        }),
        adminClient.from("audit_logs").insert({
          actor_id: targetProfile.id,
          action: "mpin_account_locked",
          entity: "login_attempts",
          entity_id: targetProfile.id,
          metadata: {
            lockout_tier: attempt.lockoutTier,
            requires_otp_reset: attempt.requiresOtpReset,
            failed_count: attempt.failedCount,
            remaining_minutes: attempt.remainingMinutes,
            ip_masked: deviceContext.ipMasked,
            device_label: deviceContext.deviceLabel,
          },
        }),
      ]);
    }

    if (attempt.requiresOtpReset) {
      return {
        success: false,
        message:
          "You have reached 15 failed MPIN attempts. For your security, please click 'Forgot MPIN?' to verify via email OTP and set a new 4-digit MPIN.",
      };
    }

    if (attempt.locked) {
      const mins = attempt.remainingMinutes || 15;
      return {
        success: false,
        message: `You have reached ${attempt.failedCount} failed MPIN attempts. Your account is temporarily locked for ${
          mins >= 60 ? "1 hour" : `${mins} minutes`
        }.`,
      };
    }

    const attemptsLeft = attempt.attemptsLeft;
    return {
      success: false,
      message: `Invalid email or 4-digit MPIN. (${attemptsLeft} ${
        attemptsLeft === 1 ? "attempt" : "attempts"
      } remaining before a temporary security cooldown.)`,
    };
  }

  // 3. Reset failed attempt counter and silently upgrade legacy v1 -> v2 HMAC MPIN
  await recordLoginAttempt(normalizedEmail, true);

  if (pepperEnabled && adminClient && (!targetProfile || !targetProfile.mpin_peppered)) {
    try {
      const upgradedPassword = deriveSupabasePasswordFromMpin(
        normalizedEmail,
        parsed.data.mpin
      );
      const { error: upgradeError } = await supabase.auth.updateUser({
        password: upgradedPassword,
      });
      if (!upgradeError) {
        await adminClient
          .from("profiles")
          .update({ mpin_peppered: true })
          .eq("id", data.user.id);
      }
    } catch (upgradeErr) {
      console.warn("[ParoKonek Auth] MPIN v1->v2 migration warning:", upgradeErr);
    }
  }

  const activeSessionId =
    (await getCurrentVerifiedSessionId(supabase)) ??
    extractSessionIdFromAccessToken(data.session?.access_token);

  await recordOrTouchUserSession({
    supabase,
    userId: data.user.id,
    sessionId: activeSessionId,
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
  const adminClient = createAdminClient();
  const canUsePepper = isMpinPepperConfigured() && Boolean(adminClient);
  const derivedPassword = canUsePepper
    ? deriveSupabasePasswordFromMpin(normalizedEmail, parsed.data.mpin)
    : deriveLegacySupabasePasswordFromMpin(normalizedEmail, parsed.data.mpin);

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

  if (canUsePepper && adminClient && data.user) {
    await adminClient
      .from("profiles")
      .update({ mpin_peppered: true })
      .eq("id", data.user.id);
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

  const adminClient = createAdminClient();
  const canUsePepper = isMpinPepperConfigured() && Boolean(adminClient);
  const derivedPassword = canUsePepper
    ? deriveSupabasePasswordFromMpin(normalizedEmail, parsed.data.newMpin)
    : deriveLegacySupabasePasswordFromMpin(normalizedEmail, parsed.data.newMpin);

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

  if (adminClient) {
    await adminClient
      .from("profiles")
      .update({ mpin_peppered: canUsePepper })
      .eq("id", verifyData.user.id);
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
