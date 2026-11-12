"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import HCaptcha from "@hcaptcha/react-hcaptcha";
import {
  X,
  Church,
  Mail,
  Lock,
  User,
  Phone,
  Eye,
  EyeOff,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Loader2,
  RefreshCw,
} from "lucide-react";
import {
  loginSchema,
  signUpSchema,
  type LoginInput,
  type SignUpInput,
} from "@/lib/validations/auth";
import {
  loginAction,
  signUpAction,
  resendVerificationEmailAction,
} from "@/lib/actions/auth";
import { PARISH_INFO } from "@/lib/constants/parish";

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

  const [showLoginPassword, setShowLoginPassword] = React.useState(false);
  const [showSignUpPassword, setShowSignUpPassword] = React.useState(false);
  const [serverError, setServerError] = React.useState<string | null>(
    initialBanner ?? null
  );
  const [verificationEmail, setVerificationEmail] = React.useState<
    string | null
  >(null);
  const [resendMessage, setResendMessage] = React.useState<string | null>(null);
  const [isResending, setIsResending] = React.useState(false);
  const [showPrivacyDetails, setShowPrivacyDetails] = React.useState(false);

  const loginCaptchaRef = React.useRef<HCaptcha | null>(null);
  const signUpCaptchaRef = React.useRef<HCaptcha | null>(null);

  const loginForm = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
      captchaToken: undefined,
    },
  });

  const signUpForm = useForm<SignUpInput>({
    resolver: zodResolver(signUpSchema),
    defaultValues: {
      fullName: "",
      contactNumber: "",
      email: "",
      password: "",
      confirmPassword: "",
      acceptedPrivacyNotice: false,
      captchaToken: undefined,
    },
  });

  React.useEffect(() => {
    if (initialBanner) {
      setServerError(initialBanner);
    }
  }, [initialBanner]);

  React.useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  const switchTab = (tab: AuthTab) => {
    setServerError(null);
    setResendMessage(null);
    setVerificationEmail(null);
    onTabChange(tab);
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
    const target =
      nextPath && nextPath.startsWith("/")
        ? nextPath
        : result.redirectTo ?? "/home";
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

    const res = await resendVerificationEmailAction(verificationEmail);
    setIsResending(false);
    setResendMessage(res.message);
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
        className="fixed inset-0 bg-foreground/40 backdrop-blur-xs transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Slide-in right sheet */}
      <div className="relative z-10 flex h-full w-full max-w-md flex-col overflow-y-auto border-l border-border bg-card text-card-foreground shadow-2xl">
        {/* Sheet Header */}
        <div className="sticky top-0 z-20 flex items-center justify-between border-b border-border bg-card/95 px-6 py-4 backdrop-blur-md">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Church className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="auth-sheet-title"
                className="text-base font-bold tracking-tight text-primary"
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
        <div className="flex-1 space-y-6 p-6">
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

          {/* Email Verification Pending View */}
          {verificationEmail ? (
            <div className="space-y-4 rounded-xl border border-border bg-muted/50 p-5">
              <div className="flex items-start gap-3">
                <CheckCircle2
                  className="mt-0.5 h-5 w-5 shrink-0 text-success"
                  aria-hidden="true"
                />
                <div className="space-y-1.5">
                  <h3 className="text-base font-bold text-foreground">
                    Verify Your Email Address
                  </h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    We sent a verification link to{" "}
                    <strong className="text-foreground">
                      {verificationEmail}
                    </strong>
                    . Please click the link in your email to activate your
                    ParoKonek account before submitting service requests.
                  </p>
                </div>
              </div>

              {resendMessage && (
                <div className="rounded-lg border border-border bg-card p-3 text-xs text-foreground">
                  {resendMessage}
                </div>
              )}

              <div className="flex flex-col gap-2 pt-2">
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
                  <span>Resend Verification Email</span>
                </button>

                <button
                  type="button"
                  onClick={() => switchTab("login")}
                  className="rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  Back to Log In
                </button>
              </div>
            </div>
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

              {/* LOG IN FORM */}
              {activeTab === "login" ? (
                <form
                  onSubmit={loginForm.handleSubmit(handleLoginSubmit)}
                  noValidate
                  className="space-y-4"
                >
                  <div className="space-y-1">
                    <h3 className="text-lg font-bold">
                      Magandang araw! Welcome back
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      Sign in with your verified email address to request
                      services or view your QR ticket.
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
                        autoComplete="email"
                        placeholder="juan.delacruz@example.com"
                        {...loginForm.register("email")}
                        className="w-full rounded-lg border border-input bg-background py-2 pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                      />
                    </div>
                    {loginForm.formState.errors.email && (
                      <p className="text-xs text-destructive">
                        {loginForm.formState.errors.email.message}
                      </p>
                    )}
                  </div>

                  {/* Password */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="login-password"
                      className="block text-xs font-semibold text-foreground"
                    >
                      Password
                    </label>
                    <div className="relative">
                      <Lock
                        className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground"
                        aria-hidden="true"
                      />
                      <input
                        id="login-password"
                        type={showLoginPassword ? "text" : "password"}
                        autoComplete="current-password"
                        placeholder="Enter your password"
                        {...loginForm.register("password")}
                        className="w-full rounded-lg border border-input bg-background py-2 pl-9 pr-10 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                      />
                      <button
                        type="button"
                        onClick={() => setShowLoginPassword((prev) => !prev)}
                        aria-label={
                          showLoginPassword ? "Hide password" : "Show password"
                        }
                        className="absolute right-2.5 top-2 rounded-md p-0.5 text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                      >
                        {showLoginPassword ? (
                          <EyeOff className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                    {loginForm.formState.errors.password && (
                      <p className="text-xs text-destructive">
                        {loginForm.formState.errors.password.message}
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
                          hCaptcha slot ready (set{" "}
                          <code className="font-mono">
                            NEXT_PUBLIC_HCAPTCHA_SITE_KEY
                          </code>{" "}
                          in <code className="font-mono">.env.local</code> to
                          enable live widget).
                        </span>
                      </div>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={loginForm.formState.isSubmitting}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-xs transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60"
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
                        : "Log In"}
                    </span>
                  </button>
                </form>
              ) : (
                /* SIGN UP FORM */
                <form
                  onSubmit={signUpForm.handleSubmit(handleSignUpSubmit)}
                  noValidate
                  className="space-y-4"
                >
                  <div className="space-y-1">
                    <h3 className="text-lg font-bold">
                      Create a Parishioner Account
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      One account per email address. You will receive a
                      verification email before submitting requests.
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
                        {...signUpForm.register("fullName")}
                        className="w-full rounded-lg border border-input bg-background py-2 pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                      />
                    </div>
                    {signUpForm.formState.errors.fullName && (
                      <p className="text-xs text-destructive">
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
                      Mobile Number
                    </label>
                    <div className="relative">
                      <Phone
                        className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground"
                        aria-hidden="true"
                      />
                      <input
                        id="signup-contact"
                        type="tel"
                        autoComplete="tel"
                        placeholder="09171234567"
                        {...signUpForm.register("contactNumber")}
                        className="w-full rounded-lg border border-input bg-background py-2 pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                      />
                    </div>
                    {signUpForm.formState.errors.contactNumber && (
                      <p className="text-xs text-destructive">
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
                        autoComplete="email"
                        placeholder="juan.delacruz@example.com"
                        {...signUpForm.register("email")}
                        className="w-full rounded-lg border border-input bg-background py-2 pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                      />
                    </div>
                    {signUpForm.formState.errors.email && (
                      <p className="text-xs text-destructive">
                        {signUpForm.formState.errors.email.message}
                      </p>
                    )}
                  </div>

                  {/* Password */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="signup-password"
                      className="block text-xs font-semibold text-foreground"
                    >
                      Password
                    </label>
                    <div className="relative">
                      <Lock
                        className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground"
                        aria-hidden="true"
                      />
                      <input
                        id="signup-password"
                        type={showSignUpPassword ? "text" : "password"}
                        autoComplete="new-password"
                        placeholder="At least 8 characters (letters & numbers)"
                        {...signUpForm.register("password")}
                        className="w-full rounded-lg border border-input bg-background py-2 pl-9 pr-10 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                      />
                      <button
                        type="button"
                        onClick={() => setShowSignUpPassword((prev) => !prev)}
                        aria-label={
                          showSignUpPassword ? "Hide password" : "Show password"
                        }
                        className="absolute right-2.5 top-2 rounded-md p-0.5 text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                      >
                        {showSignUpPassword ? (
                          <EyeOff className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                    {signUpForm.formState.errors.password && (
                      <p className="text-xs text-destructive">
                        {signUpForm.formState.errors.password.message}
                      </p>
                    )}
                  </div>

                  {/* Confirm Password */}
                  <div className="space-y-1.5">
                    <label
                      htmlFor="signup-confirm-password"
                      className="block text-xs font-semibold text-foreground"
                    >
                      Confirm Password
                    </label>
                    <div className="relative">
                      <Lock
                        className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground"
                        aria-hidden="true"
                      />
                      <input
                        id="signup-confirm-password"
                        type={showSignUpPassword ? "text" : "password"}
                        autoComplete="new-password"
                        placeholder="Re-enter your password"
                        {...signUpForm.register("confirmPassword")}
                        className="w-full rounded-lg border border-input bg-background py-2 pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                      />
                    </div>
                    {signUpForm.formState.errors.confirmPassword && (
                      <p className="text-xs text-destructive">
                        {signUpForm.formState.errors.confirmPassword.message}
                      </p>
                    )}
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
                          hCaptcha slot ready (set{" "}
                          <code className="font-mono">
                            NEXT_PUBLIC_HCAPTCHA_SITE_KEY
                          </code>{" "}
                          in <code className="font-mono">.env.local</code> to
                          enable live widget).
                        </span>
                      </div>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={signUpForm.formState.isSubmitting}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-xs transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60"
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
          Protected by Row Level Security &amp; RA 10173 Privacy Controls ·{" "}
          {PARISH_INFO.name}
        </div>
      </div>
    </div>
  );
}

