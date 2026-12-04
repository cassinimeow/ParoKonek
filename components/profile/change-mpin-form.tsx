"use client";

import * as React from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  KeyRound,
  Mail,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Eye,
  EyeOff,
} from "lucide-react";
import {
  changeMpinSchema,
  type ChangeMpinInput,
} from "@/lib/validations/requests";
import {
  requestMpinChangeOtpAction,
  confirmMpinChangeAction,
} from "@/lib/actions/requests";

export function ChangeMpinForm({ email }: { email: string }): React.ReactElement {
  const [otpRequested, setOtpRequested] = React.useState(false);
  const [sendingOtp, setSendingOtp] = React.useState(false);
  const [showMpin, setShowMpin] = React.useState(false);
  const [status, setStatus] = React.useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const form = useForm<ChangeMpinInput>({
    resolver: zodResolver(changeMpinSchema),
    defaultValues: {
      otpCode: "",
      newMpin: "",
      confirmNewMpin: "",
    },
  });

  const handleRequestOtp = async () => {
    setStatus(null);
    setSendingOtp(true);
    const res = await requestMpinChangeOtpAction();
    setSendingOtp(false);

    if (!res.success) {
      setStatus({ type: "error", message: res.message });
      return;
    }

    setOtpRequested(true);
    setStatus({ type: "success", message: res.message });
  };

  const onSubmit = async (values: ChangeMpinInput) => {
    setStatus(null);
    const res = await confirmMpinChangeAction(values);
    if (!res.success) {
      setStatus({ type: "error", message: res.message });
      return;
    }

    form.reset();
    setOtpRequested(false);
    setStatus({ type: "success", message: res.message });
  };

  return (
    <div className="space-y-4 rounded-lg border border-border bg-card p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-primary" aria-hidden="true" />
            <h2 className="font-display text-lg font-bold">Change 4-Digit MPIN</h2>
          </div>
          <p className="text-xs text-muted-foreground">
            Requires a 6–8 digit verification code sent to <strong>{email}</strong>.
          </p>
        </div>

        <button
          type="button"
          disabled={sendingOtp}
          onClick={handleRequestOtp}
          className="inline-flex min-h-10 items-center gap-2 rounded-md border border-border bg-background px-3.5 py-2 text-xs font-semibold text-foreground transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60"
        >
          {sendingOtp ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Mail className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
          )}
          <span>
            {sendingOtp
              ? "Sending Code..."
              : otpRequested
              ? "Resend Code"
              : "Send Verification Code"}
          </span>
        </button>
      </div>

      {status && (
        <div
          role="alert"
          className={`flex items-start gap-2.5 rounded-lg border p-3.5 text-xs ${
            status.type === "success"
              ? "border-success/40 bg-success/10 text-foreground"
              : "border-destructive/40 bg-destructive/10 text-foreground"
          }`}
        >
          {status.type === "success" ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden="true" />
          )}
          <span>{status.message}</span>
        </div>
      )}

      {otpRequested && (
        <form
          onSubmit={form.handleSubmit(onSubmit)}
          noValidate
          className="space-y-4 border-t border-border pt-4"
        >
          <div className="space-y-1.5">
            <label htmlFor="mpin-otp" className="block text-xs font-semibold">
              Email Verification Code (6–8 digits)
            </label>
            <input
              id="mpin-otp"
              type="text"
              inputMode="numeric"
              maxLength={8}
              placeholder="Enter code from email"
              aria-invalid={Boolean(form.formState.errors.otpCode) || undefined}
              aria-describedby={
                form.formState.errors.otpCode ? "mpin-otp-error" : undefined
              }
              {...form.register("otpCode", {
                onChange: (e) => {
                  e.target.value = e.target.value.replace(/\D/g, "").slice(0, 8);
                },
              })}
              className="min-h-11 w-full rounded-lg border border-input bg-background px-3 py-2 font-mono text-base tracking-[0.3em] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            />
            {form.formState.errors.otpCode && (
              <p id="mpin-otp-error" className="text-xs text-destructive">
                {form.formState.errors.otpCode.message}
              </p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="new-mpin" className="block text-xs font-semibold">
                New 4-Digit MPIN
              </label>
              <div className="relative">
                <input
                  id="new-mpin"
                  type={showMpin ? "text" : "password"}
                  inputMode="numeric"
                  maxLength={4}
                  placeholder="••••"
                  aria-invalid={Boolean(form.formState.errors.newMpin) || undefined}
                  aria-describedby={
                    form.formState.errors.newMpin ? "new-mpin-error" : undefined
                  }
                  {...form.register("newMpin", {
                    onChange: (e) => {
                      e.target.value = e.target.value.replace(/\D/g, "").slice(0, 4);
                    },
                  })}
                  className="min-h-11 w-full rounded-lg border border-input bg-background py-2 pl-3 pr-11 font-mono text-base tracking-[0.35em] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                />
                <button
                  type="button"
                  onClick={() => setShowMpin((p) => !p)}
                  aria-label={showMpin ? "Hide MPIN" : "Show MPIN"}
                  className="absolute right-0.5 top-0.5 inline-flex h-10 w-10 items-center justify-center rounded-md text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
                >
                  {showMpin ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
              {form.formState.errors.newMpin && (
                <p id="new-mpin-error" className="text-xs text-destructive">
                  {form.formState.errors.newMpin.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="confirm-new-mpin"
                className="block text-xs font-semibold"
              >
                Confirm New 4-Digit MPIN
              </label>
              <input
                id="confirm-new-mpin"
                type={showMpin ? "text" : "password"}
                inputMode="numeric"
                maxLength={4}
                placeholder="••••"
                aria-invalid={
                  Boolean(form.formState.errors.confirmNewMpin) || undefined
                }
                aria-describedby={
                  form.formState.errors.confirmNewMpin
                    ? "confirm-new-mpin-error"
                    : undefined
                }
                {...form.register("confirmNewMpin", {
                  onChange: (e) => {
                    e.target.value = e.target.value.replace(/\D/g, "").slice(0, 4);
                  },
                })}
                className="min-h-11 w-full rounded-lg border border-input bg-background px-3 py-2 font-mono text-base tracking-[0.35em] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
              />
              {form.formState.errors.confirmNewMpin && (
                <p id="confirm-new-mpin-error" className="text-xs text-destructive">
                  {form.formState.errors.confirmNewMpin.message}
                </p>
              )}
            </div>
          </div>

          <button
            type="submit"
            disabled={form.formState.isSubmitting}
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-xs transition-opacity hover:opacity-90 disabled:opacity-60"
          >
            {form.formState.isSubmitting && (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            )}
            <span>
              {form.formState.isSubmitting ? "Updating MPIN..." : "Update 4-Digit MPIN"}
            </span>
          </button>
        </form>
      )}
    </div>
  );
}

