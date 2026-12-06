"use client";

import * as React from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import HCaptcha from "@hcaptcha/react-hcaptcha";
import {
  X,
  Mail,
  KeyRound,
  User,
  Eye,
  EyeOff,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Loader2,
  RefreshCw,
  ArrowLeft,
} from "lucide-react";
import { PhMobileInput } from "@/components/ph-mobile-input";
import {
  forgotMpinRequestSchema,
  forgotMpinResetSchema,
  loginSchema,
  signUpSchema,
  type ForgotMpinRequestInput,
  type ForgotMpinResetInput,
  type LoginInput,
  type SignUpInput,
} from "@/lib/validations/auth";
import {
  loginAction,
  signUpAction,
  verifySignUpOtpAction,
  resendVerificationEmailAction,
  requestForgotMpinOtpAction,
  resetForgottenMpinAction,
} from "@/lib/actions/auth";
import { PARISH_INFO } from "@/lib/constants/parish";
import { resolveSafeInternalPath } from "@/lib/utils/safe-redirect";

export type AuthTab = "login" | "signup";

interface AuthSheetProps {
  open: boolean;
  activeTab: AuthTab;
  onTabChange: (tab: AuthTab) => void;
  onClose: () => void;
  nextPath?: string | null;
  initialBanner?: string | null;
}

export function AuthSheet({
  open,
  activeTab,
  onTabChange,
  onClose,
  nextPath,
  initialBanner,
}: AuthSheetProps): React.ReactElement | null {
  const router = useRouter();
  const siteKey = process.env.NEXT_PUBLIC_HCAPTCHA_SITE_KEY?.trim() || "";

  const [showLoginMpin, setShowLoginMpin] = React.useState(false);
  const [showSignUpMpin, setShowSignUpMpin] = React.useState(false);
  const [showForgotMpin, setShowForgotMpin] = React.useState(false);
  const [forgotStep, setForgotStep] = React.useState<"idle" | "request" | "reset">("idle");
  const [forgotNotice, setForgotNotice] = React.useState<string | null>(null);
  const [serverError, setServerError] = React.useState<string | null>(
    initialBanner ?? null
  );
  const [verificationEmail, setVerificationEmail] = React.useState<
    string | null
  >(null);
  const [otpCode, setOtpCode] = React.useState("");
  const [otpError, setOtpError] = React.useState<string | null>(null);
  const [isVerifyingOtp, setIsVerifyingOtp] = React.useState(false);
  const [resendMessage, setResendMessage] = React.useState<string | null>(null);
  const [isResending, setIsResending] = React.useState(false);
  const [showPrivacyDetails, setShowPrivacyDetails] = React.useState(false);

  const loginCaptchaRef = React.useRef<HCaptcha | null>(null);
  const signUpCaptchaRef = React.useRef<HCaptcha | null>(null);
  const forgotCaptchaRef = React.useRef<HCaptcha | null>(null);
  const forgotHeadingRef = React.useRef<HTMLHeadingElement | null>(null);
  const sheetRef = React.useRef<HTMLDivElement | null>(null);
  const previousFocusRef = React.useRef<HTMLElement | null>(null);

  const loginForm = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      mpin: "",
      captchaToken: undefined,
    },
  });

  const signUpForm = useForm<SignUpInput>({
    resolver: zodResolver(signUpSchema),
    defaultValues: {
      fullName: "",
      contactNumber: "",
      email: "",
      mpin: "",
      confirmMpin: "",
      acceptedPrivacyNotice: false,
      captchaToken: undefined,
    },
  });

  const forgotRequestForm = useForm<ForgotMpinRequestInput>({
    resolver: zodResolver(forgotMpinRequestSchema),
    defaultValues: {
      email: "",
      captchaToken: undefined,
    },
  });

  const forgotResetForm = useForm<ForgotMpinResetInput>({
    resolver: zodResolver(forgotMpinResetSchema),
    defaultValues: {
      email: "",
      otpCode: "",
      newMpin: "",
      confirmNewMpin: "",
    },
  });

  React.useEffect(() => {
    if (forgotStep !== "idle") {
      forgotHeadingRef.current?.focus();
    }
  }, [forgotStep]);

  React.useEffect(() => {
    if (initialBanner) {
      setServerError(initialBanner);
    }
  }, [initialBanner]);

  React.useEffect(() => {
    if (!open) {
      setForgotStep("idle");
      setForgotNotice(null);
      if (previousFocusRef.current?.isConnected) {
        previousFocusRef.current.focus();
      }
      previousFocusRef.current = null;
      return;
    }

    if (document.activeElement instanceof HTMLElement) {
      previousFocusRef.current = document.activeElement;
    }
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    sheetRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
        return;
      }
      if (event.key === "Tab" && sheetRef.current) {
        const focusables = Array.from(
          sheetRef.current.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  const switchTab = (tab: AuthTab) => {
    setServerError(null);
    setResendMessage(null);
    setVerificationEmail(null);
    setForgotStep("idle");
    setForgotNotice(null);
    loginForm.clearErrors();
    signUpForm.clearErrors();
    forgotRequestForm.clearErrors();
    forgotResetForm.clearErrors();
    onTabChange(tab);
  };

  const openForgotMpinFlow = () => {
    const typedEmail = loginForm.getValues("email").trim();
    setServerError(null);
    setResendMessage(null);
    setForgotNotice(null);
    forgotRequestForm.reset({ email: typedEmail, captchaToken: undefined });
    forgotResetForm.reset({
      email: typedEmail,
      otpCode: "",
      newMpin: "",
      confirmNewMpin: "",
    });
    setForgotStep("request");
  };

  const handleForgotRequestSubmit = async (values: ForgotMpinRequestInput) => {
    setServerError(null);
    setForgotNotice(null);

    const result = await requestForgotMpinOtpAction(values);
    if (!result.success) {
      forgotCaptchaRef.current?.resetCaptcha();
      forgotRequestForm.setValue("captchaToken", undefined);
      setServerError(result.message);
      return;
    }

    const emailToReset = result.email ?? values.email.trim().toLowerCase();
    forgotResetForm.reset({
      email: emailToReset,
      otpCode: "",
      newMpin: "",
      confirmNewMpin: "",
    });
    setForgotNotice(result.message);
    setForgotStep("reset");
  };

  const handleForgotResetSubmit = async (values: ForgotMpinResetInput) => {
    setServerError(null);

    const result = await resetForgottenMpinAction(values);
    if (!result.success) {
      setServerError(result.message);
      return;
    }

    setForgotStep("idle");
    setForgotNotice(null);
    onClose();
    const target = resolveSafeInternalPath(
      nextPath,
      result.redirectTo ?? "/home"
    );
    router.push(target);
    router.refresh();
  };

  const sanitizeOtpDigitsOnly = (
    event: React.FormEvent<HTMLInputElement>
  ): void => {
    const input = event.currentTarget;
    const cleaned = input.value.replace(/\D/g, "").slice(0, 8);
    if (input.value !== cleaned) {
      input.value = cleaned;
    }
  };

  const sanitizeDigitsOnly = (
    event: React.FormEvent<HTMLInputElement>
  ): void => {
    const input = event.currentTarget;
    const cleaned = input.value.replace(/\D/g, "").slice(0, 4);
    if (input.value !== cleaned) {
      input.value = cleaned;
    }
  };

  const handleLoginSubmit = async (values: LoginInput) => {
    setServerError(null);
    setResendMessage(null);

    const result = await loginAction(values);

    if (!result.success) {
      loginCaptchaRef.current?.resetCaptcha();
      loginForm.setValue("captchaToken", undefined);

      if (result.requiresEmailVerification && result.email) {
        setVerificationEmail(result.email);
      }
      setServerError(result.message);
      return;
    }

    onClose();
    const target = resolveSafeInternalPath(
      nextPath,
      result.redirectTo ?? "/home"
    );
    router.push(target);
    router.refresh();
  };

  const handleSignUpSubmit = async (values: SignUpInput) => {
    setServerError(null);
    setResendMessage(null);

    const result = await signUpAction(values);

    if (!result.success) {
      signUpCaptchaRef.current?.resetCaptcha();
      signUpForm.setValue("captchaToken", undefined);
      setServerError(result.message);
      return;
    }

    if (result.requiresEmailVerification && result.email) {
      setVerificationEmail(result.email);
      signUpForm.reset();
      return;
    }

    onClose();
    router.push(result.redirectTo ?? "/home");
    router.refresh();
  };

  const handleResendVerification = async () => {
    if (!verificationEmail) return;
    setIsResending(true);
    setResendMessage(null);
    setOtpError(null);

    const res = await resendVerificationEmailAction(verificationEmail);
    setIsResending(false);
    setResendMessage(res.message);
  };

  const handleVerifyOtp = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!verificationEmail) return;

    setOtpError(null);
    setResendMessage(null);
    setIsVerifyingOtp(true);

    const result = await verifySignUpOtpAction({
      email: verificationEmail,
      token: otpCode,
    });

    setIsVerifyingOtp(false);

    if (!result.success) {
      setOtpError(result.message);
      return;
    }

    onClose();
    router.push(result.redirectTo ?? "/home?verified=1");
    router.refresh();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-sheet-title"
    >
      {/* Backdrop overlay */}
      <div
        className="pk-fade-in fixed inset-0 bg-foreground/40 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Slide-in right sheet */}
      <div
        ref={sheetRef}
        tabIndex={-1}
        className="pk-sheet-right-in relative z-10 flex h-full w-full max-w-md flex-col overflow-y-auto border-l border-border bg-card text-card-foreground shadow-2xl focus:outline-none"
      >
        {/* Sheet Header */}
        <div className="sticky top-0 z-20 flex items-center justify-between border-b border-border bg-card/95 px-6 py-4 backdrop-blur-md">
          <div className="flex items-center gap-2.5">
            <Image
              src="/parokonek-logo.jpg"
              alt="ParoKonek Logo"
              width={36}
              height={36}
              className="h-9 w-9 rounded-lg border border-border bg-white object-cover"
            />
            <div>
              <h2
                id="auth-sheet-title"
                className="font-display text-lg font-bold tracking-tight text-primary"
              >
                {PARISH_INFO.systemName} Account
              </h2>
              <p className="text-xs text-muted-foreground">
                {PARISH_INFO.name}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close authentication panel"
            className="rounded-lg border border-border bg-background p-2 text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Sheet Body */}
        <div
          key={
            verificationEmail
              ? "otp"
              : forgotStep !== "idle"
                ? `forgot-${forgotStep}`
                : activeTab
          }
          className="pk-fade-in flex-1 space-y-6 p-6"
        >
          {/* Mode Tabs */}
          <div
            role="tablist"
            aria-label="Authentication mode"
            className="grid grid-cols-2 rounded-lg border border-border bg-muted p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "login"}
              onClick={() => switchTab("login")}
              className={`rounded-md py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                activeTab === "login"
                  ? "bg-card text-primary shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Log In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "signup"}
              onClick={() => switchTab("signup")}
              className={`rounded-md py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                activeTab === "signup"
                  ? "bg-card text-primary shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Sign Up
            </button>
          </div>

          {/* Email OTP Verification View */}
          {verificationEmail ? (
            <form
              onSubmit={handleVerifyOtp}
              className="space-y-4 rounded-xl border border-border bg-muted/50 p-5"
            >
              <div className="flex items-start gap-3">
                <CheckCircle2
                  className="mt-0.5 h-5 w-5 shrink-0 text-success"
                  aria-hidden="true"
                />
                <div className="space-y-1.5">
                  <h3 className="text-base font-bold text-foreground">
                    Enter Verification Code
                  </h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    We sent a verification code to{" "}
                    <strong className="text-foreground">
                      {verificationEmail}
                    </strong>
                    . Enter it below to verify your account and sign in.
                  </p>
                </div>
              </div>

              {otpError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-foreground"
                >
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0 text-destructive"
                    aria-hidden="true"
                  />
                  <span>{otpError}</span>
                </div>
              )}

              {resendMessage && (
                <div className="rounded-lg border border-border bg-card p-3 text-xs text-foreground">
                  {resendMessage}
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="verify-otp-input"
                  className="block text-xs font-semibold text-foreground"
                >
                  Verification Code (6–8 digits)
                </label>
                <input
                  id="verify-otp-input"
                  name="otp"
                  type="text"
                  inputMode="numeric"
                  maxLength={8}
                  pattern="[0-9]{6,8}"
                  autoComplete="one-time-code"
                  placeholder="Enter OTP code"
                  value={otpCode}
                  onChange={(e) =>
                    setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 8))
                  }
                  className="w-full rounded-lg border border-input bg-background py-2.5 px-4 text-center font-mono text-xl tracking-[0.35em] text-foreground placeholder:tracking-normal placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                />
              </div>

              <div className="flex flex-col gap-2 pt-1">
                <button
                  type="submit"
                  disabled={isVerifyingOtp || otpCode.length < 6}
                  className="pk-press inline-flex items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60"
                >
                  {isVerifyingOtp && (
                    <Loader2
                      className="h-4 w-4 animate-spin"
                      aria-hidden="true"
                    />
                  )}
                  <span>
                    {isVerifyingOtp ? "Verifying..." : "Verify & Continue"}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={isResending}
                  onClick={handleResendVerification}
                  className="inline-flex items-center justify-center gap-2 rounded-lg border border-border bg-card px-4 py-2.5 text-sm font-semibold text-foreground transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60"
                >
                  {isResending ? (
                    <Loader2
                      className="h-4 w-4 animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>Resend OTP Code</span>
                </button>

                <button
                  type="button"
                  onClick={() => switchTab("login")}
                  className="rounded-lg px-4 py-2 text-xs font-semibold text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  Back to Log In
                </button>
              </div>
            </form>
          ) : (
            <>
              {/* Server error alert */}
              {serverError && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-lg border border-destructive/40 bg-destructive/10 p-3.5 text-xs text-foreground"
                >
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0 text-destructive"
                    aria-hidden="true"
                  />
                  <span>{serverError}</span>
                </div>
              )}

              {/* FORGOT MPIN RECOVERY FLOW */}
              {forgotStep !== "idle" ? (
                forgotStep === "request" ? (
                  <form
                    key="forgot-request"
                    onSubmit={forgotRequestForm.handleSubmit(
                      handleForgotRequestSubmit
                    )}
                    noValidate
                    className="space-y-4"
                  >
                    <div className="space-y-1">
                      <h3
                        ref={forgotHeadingRef}
                        tabIndex={-1}
                        className="text-lg font-bold focus:outline-none"
                      >
                        Reset Your 4-Digit MPIN
                      </h3>
                      <p className="text-xs text-muted-foreground">
                        Enter your registered email address and we&apos;ll send a
                        one-time verification code so you can set a new 4-digit
                        MPIN.
                      </p>
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="forgot-email"
                        className="block text-xs font-semibold text-foreground"
                      >
                        Registered Email Address
                      </label>
                      <div className="relative">
                        <Mail
                          className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground"
                          aria-hidden="true"
                        />
                        <input
                          id="forgot-email"
                          type="email"
                          autoComplete="username"
                          spellCheck={false}
                          enterKeyHint="done"
                          required
                          placeholder="juan.delacruz@example.com"
                          aria-invalid={
                            Boolean(forgotRequestForm.formState.errors.email) ||
                            undefined
                          }
                          aria-describedby={
                            forgotRequestForm.formState.errors.email
                              ? "forgot-email-error"
                              : undefined
                          }
                          {...forgotRequestForm.register("email")}
                          className="min-h-11 w-full rounded-lg border border-input bg-background py-2 pl-9 pr-3 text-base text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:text-sm"
                        />
                      </div>
                      {forgotRequestForm.formState.errors.email && (
                        <p id="forgot-email-error" className="text-xs text-destructive">
                          {forgotRequestForm.formState.errors.email.message}
                        </p>
                      )}
                    </div>

                    <div className="space-y-1.5 pt-1">
                      {siteKey ? (
                        <div className="flex justify-center overflow-hidden rounded-lg border border-border bg-muted/40 py-2">
                          <HCaptcha
                            ref={forgotCaptchaRef}
                            sitekey={siteKey}
                            onVerify={(token) =>
                              forgotRequestForm.setValue("captchaToken", token)
                            }
                            onExpire={() =>
                              forgotRequestForm.setValue(
                                "captchaToken",
                                undefined
                              )
                            }
                          />
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
                          <ShieldCheck
                            className="h-4 w-4 shrink-0 text-primary"
                            aria-hidden="true"
                          />
                          <span>
                            Protected by email OTP verification &amp; hCaptcha.
                          </span>
                        </div>
                      )}
                    </div>

                    <button
                      type="submit"
                      disabled={forgotRequestForm.formState.isSubmitting}
                      className="pk-press inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60"
                    >
                      {forgotRequestForm.formState.isSubmitting && (
                        <Loader2
                          className="h-4 w-4 animate-spin"
                          aria-hidden="true"
                        />
                      )}
                      <span>
                        {forgotRequestForm.formState.isSubmitting
                          ? "Sending Code..."
                          : "Send Verification Code"}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => switchTab("login")}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Back to Log In</span>
                    </button>
                  </form>
                ) : (
                  <form
                    key="forgot-reset"
                    onSubmit={forgotResetForm.handleSubmit(
                      handleForgotResetSubmit
                    )}
                    noValidate
                    className="space-y-4"
                  >
                    <div className="space-y-1">
                      <h3
                        ref={forgotHeadingRef}
                        tabIndex={-1}
                        className="text-lg font-bold focus:outline-none"
                      >
                        Enter Code &amp; New MPIN
                      </h3>
                      <p className="text-xs text-muted-foreground">
                        Verify the code emailed to{" "}
                        <strong className="text-foreground">
                          {forgotResetForm.watch("email")}
                        </strong>{" "}
                        and choose a new 4-digit MPIN.
                      </p>
                    </div>

                    {forgotNotice && (
                      <div
                        role="status"
                        className="flex items-start gap-2.5 rounded-lg border border-success/40 bg-success/10 p-3 text-xs text-foreground"
                      >
                        <CheckCircle2
                          className="mt-0.5 h-4 w-4 shrink-0 text-success"
                          aria-hidden="true"
                        />
                        <span>{forgotNotice}</span>
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <label
                        htmlFor="forgot-otp"
                        className="block text-xs font-semibold text-foreground"
                      >
                        Email Verification Code (6–8 digits)
                      </label>
                      <input
                        id="forgot-otp"
                        type="text"
                        inputMode="numeric"
                        maxLength={8}
                        pattern="[0-9]{6,8}"
                        autoComplete="one-time-code"
                        spellCheck={false}
                        enterKeyHint="next"
                        required
                        placeholder="Enter OTP code"
                        onInput={sanitizeOtpDigitsOnly}
                        aria-invalid={
                          Boolean(forgotResetForm.formState.errors.otpCode) ||
                          undefined
                        }
                        aria-describedby={
                          forgotResetForm.formState.errors.otpCode
                            ? "forgot-otp-error"
                            : undefined
                        }
                        {...forgotResetForm.register("otpCode")}
                        className="min-h-11 w-full rounded-lg border border-input bg-background px-4 py-2 text-center font-mono text-lg tracking-[0.35em] text-foreground placeholder:tracking-normal placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                      />
                      {forgotResetForm.formState.errors.otpCode && (
                        <p id="forgot-otp-error" className="text-xs text-destructive">
                          {forgotResetForm.formState.errors.otpCode.message}
                        </p>
                      )}
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <label
                          htmlFor="forgot-new-mpin"
                          className="block text-xs font-semibold text-foreground"
                        >
                          New 4-Digit MPIN
                        </label>
                        <div className="relative">
                          <KeyRound
                            className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground"
                            aria-hidden="true"
                          />
                          <input
                            id="forgot-new-mpin"
                            type={showForgotMpin ? "text" : "password"}
                            inputMode="numeric"
                            maxLength={4}
                            pattern="[0-9]{4}"
                            autoComplete="new-password"
                            enterKeyHint="next"
                            required
                            placeholder="••••"
                            onInput={sanitizeDigitsOnly}
                            aria-invalid={
                              Boolean(
                                forgotResetForm.formState.errors.newMpin
                              ) || undefined
                            }
                            aria-describedby={
                              forgotResetForm.formState.errors.newMpin
                                ? "forgot-new-mpin-error"
                                : undefined
                            }
                            {...forgotResetForm.register("newMpin")}
                            className="min-h-11 w-full rounded-lg border border-input bg-background py-2 pl-9 pr-11 font-mono text-base tracking-[0.35em] text-foreground placeholder:tracking-normal placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                          />
                          <button
                            type="button"
                            onClick={() => setShowForgotMpin((prev) => !prev)}
                            aria-pressed={showForgotMpin}
                            aria-label={
                              showForgotMpin
                                ? "Hide new 4-digit MPIN"
                                : "Show new 4-digit MPIN"
                            }
                            className="absolute right-0.5 top-0.5 inline-flex h-10 w-10 items-center justify-center rounded-md text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                          >
                            {showForgotMpin ? (
                              <EyeOff className="h-4 w-4" aria-hidden="true" />
                            ) : (
                              <Eye className="h-4 w-4" aria-hidden="true" />
                            )}
                          </button>
                        </div>
                        {forgotResetForm.formState.errors.newMpin && (
                          <p id="forgot-new-mpin-error" className="text-xs text-destructive">
                            {forgotResetForm.formState.errors.newMpin.message}
                          </p>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <label
                          htmlFor="forgot-confirm-mpin"
                          className="block text-xs font-semibold text-foreground"
                        >
                          Confirm New MPIN
                        </label>
                        <div className="relative">
                          <KeyRound
                            className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground"
                            aria-hidden="true"
                          />
                          <input
                            id="forgot-confirm-mpin"
                            type={showForgotMpin ? "text" : "password"}
                            inputMode="numeric"
                            maxLength={4}
                            pattern="[0-9]{4}"
                            autoComplete="new-password"
                            enterKeyHint="done"
                            required
                            placeholder="••••"
                            onInput={sanitizeDigitsOnly}
                            aria-invalid={
                              Boolean(
                                forgotResetForm.formState.errors.confirmNewMpin
                              ) || undefined
                            }
                            aria-describedby={
                              forgotResetForm.formState.errors.confirmNewMpin
                                ? "forgot-confirm-mpin-error"
                                : undefined
                            }
                            {...forgotResetForm.register("confirmNewMpin")}
                            className="min-h-11 w-full rounded-lg border border-input bg-background py-2 pl-9 pr-3 font-mono text-base tracking-[0.35em] text-foreground placeholder:tracking-normal placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                          />
                        </div>
                        {forgotResetForm.formState.errors.confirmNewMpin && (
                          <p id="forgot-confirm-mpin-error" className="text-xs text-destructive">
                            {
                              forgotResetForm.formState.errors.confirmNewMpin
                                .message
                            }
                          </p>
                        )}
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={forgotResetForm.formState.isSubmitting}
                      className="pk-press inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60"
                    >
                      {forgotResetForm.formState.isSubmitting && (
                        <Loader2
                          className="h-4 w-4 animate-spin"
                          aria-hidden="true"
                        />
                      )}
                      <span>
                        {forgotResetForm.formState.isSubmitting
                          ? "Resetting MPIN..."
                          : "Reset MPIN & Sign In"}
                      </span>
                    </button>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setServerError(null);
                          setForgotStep("request");
                        }}
                        className="rounded-lg px-2 py-1.5 text-xs font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                      >
                        Request New Code
                      </button>
                      <button
                        type="button"
                        onClick={() => switchTab("login")}
                        className="rounded-lg px-2 py-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                      >
                        Back to Log In
                      </button>
                    </div>
                  </form>
                )
              ) : /* LOG IN FORM */
              activeTab === "login" ? (
                <form
                  key="login"
                  onSubmit={loginForm.handleSubmit(handleLoginSubmit)}
                  noValidate
                  className="space-y-4"
                >
                  <div className="space-y-1">
                    <h3 className="text-lg font-bold">
                      Magandang araw! Welcome back
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      Sign in with your verified email address and your{" "}
                      <strong>4-digit MPIN</strong>.
                    </p>
                  </div>

                  {/* Email */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="login-email"
                      className="block text-xs font-semibold text-foreground"
                    >
                      Email Address
                    </label>
                    <div className="relative">
                      <Mail
                        className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground"
                        aria-hidden="true"
                      />
                      <input
                        id="login-email"
                        type="email"
                        autoComplete="username"
                        spellCheck={false}
                        enterKeyHint="next"
                        required
                        placeholder="juan.delacruz@example.com"
                        aria-invalid={
                          Boolean(loginForm.formState.errors.email) || undefined
                        }
                        aria-describedby={
                          loginForm.formState.errors.email
                            ? "login-email-error"
                            : undefined
                        }
                        {...loginForm.register("email")}
                        className="min-h-11 w-full rounded-lg border border-input bg-background py-2 pl-9 pr-3 text-base text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:text-sm"
                      />
                    </div>
                    {loginForm.formState.errors.email && (
                      <p id="login-email-error" className="text-xs text-destructive">
                        {loginForm.formState.errors.email.message}
                      </p>
                    )}
                  </div>

                  {/* 4-Digit MPIN */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="login-mpin"
                        className="block text-xs font-semibold text-foreground"
                      >
                        4-Digit MPIN
                      </label>
                      <button
                        type="button"
                        onClick={openForgotMpinFlow}
                        className="rounded-sm text-xs font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                      >
                        Forgot MPIN?
                      </button>
                    </div>
                    <div className="relative">
                      <KeyRound
                        className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground"
                        aria-hidden="true"
                      />
                      <input
                        id="login-mpin"
                        type={showLoginMpin ? "text" : "password"}
                        inputMode="numeric"
                        maxLength={4}
                        pattern="[0-9]{4}"
                        autoComplete="current-password"
                        enterKeyHint="done"
                        required
                        placeholder="••••"
                        onInput={sanitizeDigitsOnly}
                        aria-invalid={
                          Boolean(loginForm.formState.errors.mpin) || undefined
                        }
                        aria-describedby={
                          loginForm.formState.errors.mpin
                            ? "login-mpin-error"
                            : undefined
                        }
                        {...loginForm.register("mpin")}
                        className="min-h-11 w-full rounded-lg border border-input bg-background py-2 pl-9 pr-11 font-mono text-base tracking-[0.4em] text-foreground placeholder:tracking-normal placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                      />
                      <button
                        type="button"
                        onClick={() => setShowLoginMpin((prev) => !prev)}
                        aria-pressed={showLoginMpin}
                        aria-label={
                          showLoginMpin ? "Hide 4-digit MPIN" : "Show 4-digit MPIN"
                        }
                        className="absolute right-0.5 top-0.5 inline-flex h-10 w-10 items-center justify-center rounded-md text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                      >
                        {showLoginMpin ? (
                          <EyeOff className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                    {loginForm.formState.errors.mpin && (
                      <p id="login-mpin-error" className="text-xs text-destructive">
                        {loginForm.formState.errors.mpin.message}
                      </p>
                    )}
                  </div>

                  {/* hCaptcha Widget */}
                  <div className="space-y-1.5 pt-1">
                    {siteKey ? (
                      <div className="flex justify-center overflow-hidden rounded-lg border border-border bg-muted/40 py-2">
                        <HCaptcha
                          ref={loginCaptchaRef}
                          sitekey={siteKey}
                          onVerify={(token) =>
                            loginForm.setValue("captchaToken", token)
                          }
                          onExpire={() =>
                            loginForm.setValue("captchaToken", undefined)
                          }
                        />
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
                        <ShieldCheck
                          className="h-4 w-4 shrink-0 text-primary"
                          aria-hidden="true"
                        />
                        <span>
                          Protected by 5-attempt MPIN lockout and automated bot verification.
                        </span>
                      </div>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={loginForm.formState.isSubmitting}
                    className="pk-press inline-flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60"
                  >
                    {loginForm.formState.isSubmitting && (
                      <Loader2
                        className="h-4 w-4 animate-spin"
                        aria-hidden="true"
                      />
                    )}
                    <span>
                      {loginForm.formState.isSubmitting
                        ? "Signing in..."
                        : "Log In with MPIN"}
                    </span>
                  </button>
                </form>
              ) : (
                /* SIGN UP FORM */
                <form
                  key="signup"
                  onSubmit={signUpForm.handleSubmit(handleSignUpSubmit)}
                  noValidate
                  className="space-y-4"
                >
                  <div className="space-y-1">
                    <h3 className="text-lg font-bold">
                      Create a Parishioner Account
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      Register with your email address and set an easy-to-remember{" "}
                      <strong>4-digit MPIN</strong>.
                    </p>
                  </div>

                  {/* Full Name */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="signup-fullname"
                      className="block text-xs font-semibold text-foreground"
                    >
                      Full Name
                    </label>
                    <div className="relative">
                      <User
                        className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground"
                        aria-hidden="true"
                      />
                      <input
                        id="signup-fullname"
                        type="text"
                        autoComplete="name"
                        placeholder="Juan Dela Cruz"
                        aria-invalid={
                          Boolean(signUpForm.formState.errors.fullName) ||
                          undefined
                        }
                        aria-describedby={
                          signUpForm.formState.errors.fullName
                            ? "signup-fullname-error"
                            : undefined
                        }
                        {...signUpForm.register("fullName")}
                        className="min-h-11 w-full rounded-lg border border-input bg-background py-2 pl-9 pr-3 text-base text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:text-sm"
                      />
                    </div>
                    {signUpForm.formState.errors.fullName && (
                      <p id="signup-fullname-error" className="text-xs text-destructive">
                        {signUpForm.formState.errors.fullName.message}
                      </p>
                    )}
                  </div>

                  {/* Contact Number */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="signup-contact"
                      className="block text-xs font-semibold text-foreground"
                    >
                      Mobile Number{" "}
                      <span className="font-normal text-muted-foreground">
                        (Optional, PH +63)
                      </span>
                    </label>
                    <Controller
                      control={signUpForm.control}
                      name="contactNumber"
                      render={({ field }) => (
                        <PhMobileInput
                          id="signup-contact"
                          name="contactNumber"
                          value={field.value ?? ""}
                          onChange={field.onChange}
                          onBlur={field.onBlur}
                          showIcon
                          placeholder="9171234567"
                          ariaInvalid={Boolean(
                            signUpForm.formState.errors.contactNumber
                          )}
                          ariaDescribedBy={
                            signUpForm.formState.errors.contactNumber
                              ? "signup-contact-error"
                              : undefined
                          }
                        />
                      )}
                    />
                    {signUpForm.formState.errors.contactNumber && (
                      <p
                        id="signup-contact-error"
                        className="text-xs text-destructive"
                      >
                        {signUpForm.formState.errors.contactNumber.message}
                      </p>
                    )}
                  </div>

                  {/* Email */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="signup-email"
                      className="block text-xs font-semibold text-foreground"
                    >
                      Email Address
                    </label>
                    <div className="relative">
                      <Mail
                        className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground"
                        aria-hidden="true"
                      />
                      <input
                        id="signup-email"
                        type="email"
                        autoComplete="username"
                        spellCheck={false}
                        enterKeyHint="next"
                        required
                        placeholder="juan.delacruz@example.com"
                        aria-invalid={
                          Boolean(signUpForm.formState.errors.email) ||
                          undefined
                        }
                        aria-describedby={
                          signUpForm.formState.errors.email
                            ? "signup-email-error"
                            : undefined
                        }
                        {...signUpForm.register("email")}
                        className="min-h-11 w-full rounded-lg border border-input bg-background py-2 pl-9 pr-3 text-base text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:text-sm"
                      />
                    </div>
                    {signUpForm.formState.errors.email && (
                      <p id="signup-email-error" className="text-xs text-destructive">
                        {signUpForm.formState.errors.email.message}
                      </p>
                    )}
                  </div>

                  {/* 4-Digit MPIN & Confirm MPIN side-by-side */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <label
                        htmlFor="signup-mpin"
                        className="block text-xs font-semibold text-foreground"
                      >
                        4-Digit MPIN
                      </label>
                      <div className="relative">
                        <KeyRound
                          className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground"
                          aria-hidden="true"
                        />
                        <input
                          id="signup-mpin"
                          type={showSignUpMpin ? "text" : "password"}
                          inputMode="numeric"
                          maxLength={4}
                          pattern="[0-9]{4}"
                          autoComplete="new-password"
                          placeholder="••••"
                          onInput={sanitizeDigitsOnly}
                          aria-invalid={
                            Boolean(signUpForm.formState.errors.mpin) ||
                            undefined
                          }
                          aria-describedby={
                            signUpForm.formState.errors.mpin
                              ? "signup-mpin-error"
                              : undefined
                          }
                          {...signUpForm.register("mpin")}
                          className="min-h-11 w-full rounded-lg border border-input bg-background py-2 pl-9 pr-11 font-mono text-base tracking-[0.35em] text-foreground placeholder:tracking-normal placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                        />
                        <button
                          type="button"
                          onClick={() => setShowSignUpMpin((prev) => !prev)}
                          aria-pressed={showSignUpMpin}
                          aria-label={
                            showSignUpMpin
                              ? "Hide 4-digit MPIN"
                              : "Show 4-digit MPIN"
                          }
                          className="absolute right-0.5 top-0.5 inline-flex h-10 w-10 items-center justify-center rounded-md text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                        >
                          {showSignUpMpin ? (
                            <EyeOff className="h-4 w-4" aria-hidden="true" />
                          ) : (
                            <Eye className="h-4 w-4" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                      {signUpForm.formState.errors.mpin && (
                        <p id="signup-mpin-error" className="text-xs text-destructive">
                          {signUpForm.formState.errors.mpin.message}
                        </p>
                      )}
                    </div>

                    <div className="space-y-1.5">
                      <label
                        htmlFor="signup-confirm-mpin"
                        className="block text-xs font-semibold text-foreground"
                      >
                        Confirm 4-Digit MPIN
                      </label>
                      <div className="relative">
                        <KeyRound
                          className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground"
                          aria-hidden="true"
                        />
                        <input
                          id="signup-confirm-mpin"
                          type={showSignUpMpin ? "text" : "password"}
                          inputMode="numeric"
                          maxLength={4}
                          pattern="[0-9]{4}"
                          autoComplete="new-password"
                          placeholder="••••"
                          onInput={sanitizeDigitsOnly}
                          aria-invalid={
                            Boolean(signUpForm.formState.errors.confirmMpin) ||
                            undefined
                          }
                          aria-describedby={
                            signUpForm.formState.errors.confirmMpin
                              ? "signup-confirm-mpin-error"
                              : undefined
                          }
                          {...signUpForm.register("confirmMpin")}
                          className="min-h-11 w-full rounded-lg border border-input bg-background py-2 pl-9 pr-3 font-mono text-base tracking-[0.35em] text-foreground placeholder:tracking-normal placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                        />
                      </div>
                      {signUpForm.formState.errors.confirmMpin && (
                        <p id="signup-confirm-mpin-error" className="text-xs text-destructive">
                          {signUpForm.formState.errors.confirmMpin.message}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* RA 10173 Data Privacy Notice */}
                  <div className="space-y-2 rounded-lg border border-border bg-muted/50 p-3.5">
                    <div className="flex items-start gap-2.5">
                      <input
                        id="signup-privacy"
                        type="checkbox"
                        {...signUpForm.register("acceptedPrivacyNotice")}
                        className="mt-0.5 h-4 w-4 rounded border-input accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                      />
                      <label
                        htmlFor="signup-privacy"
                        className="text-xs leading-relaxed text-foreground"
                      >
                        I have read and agree to the{" "}
                        <button
                          type="button"
                          onClick={() =>
                            setShowPrivacyDetails((prev) => !prev)
                          }
                          className="font-semibold text-primary underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-ring"
                        >
                          Data Privacy Notice (RA 10173)
                        </button>{" "}
                        of {PARISH_INFO.name}.
                      </label>
                    </div>

                    {showPrivacyDetails && (
                      <div className="rounded-md border border-border bg-card p-3 text-xs leading-relaxed text-muted-foreground space-y-1.5">
                        <p className="font-semibold text-foreground">
                          Data Privacy Act of 2012 (Republic Act No. 10173)
                        </p>
                        <p>
                          Personal data and supporting documents you submit to{" "}
                          <strong>{PARISH_INFO.systemName}</strong> are
                          collected and processed solely by{" "}
                          <strong>{PARISH_INFO.name}</strong> to verify and
                          fulfill your Baptismal Certificate and Mass Intention
                          requests.
                        </p>
                        <p>
                          Uploaded documents are stored in private encrypted
                          buckets accessible only to you and authorized parish
                          staff, and QR tickets encode only a random reference
                          code—never your personal information.
                        </p>
                      </div>
                    )}

                    {signUpForm.formState.errors.acceptedPrivacyNotice && (
                      <p className="text-xs text-destructive">
                        {
                          signUpForm.formState.errors.acceptedPrivacyNotice
                            .message
                        }
                      </p>
                    )}
                  </div>

                  {/* hCaptcha Widget */}
                  <div className="space-y-1.5">
                    {siteKey ? (
                      <div className="flex justify-center overflow-hidden rounded-lg border border-border bg-muted/40 py-2">
                        <HCaptcha
                          ref={signUpCaptchaRef}
                          sitekey={siteKey}
                          onVerify={(token) =>
                            signUpForm.setValue("captchaToken", token)
                          }
                          onExpire={() =>
                            signUpForm.setValue("captchaToken", undefined)
                          }
                        />
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
                        <ShieldCheck
                          className="h-4 w-4 shrink-0 text-primary"
                          aria-hidden="true"
                        />
                        <span>
                          Protected by 5-attempt MPIN lockout and automated bot verification.
                        </span>
                      </div>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={signUpForm.formState.isSubmitting}
                    className="pk-press inline-flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60"
                  >
                    {signUpForm.formState.isSubmitting && (
                      <Loader2
                        className="h-4 w-4 animate-spin"
                        aria-hidden="true"
                      />
                    )}
                    <span>
                      {signUpForm.formState.isSubmitting
                        ? "Creating account..."
                        : "Create Account"}
                    </span>
                  </button>
                </form>
              )}
            </>
          )}
        </div>

        {/* Sheet Footer */}
        <div className="border-t border-border bg-muted/40 px-6 py-3.5 text-center text-xs text-muted-foreground">
          Protected by Row Level Security, MPIN Lockout &amp; RA 10173 ·{" "}
          {PARISH_INFO.name}
        </div>
      </div>
    </div>
  );
}
