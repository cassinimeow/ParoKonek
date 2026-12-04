"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, AlertCircle, Loader2 } from "lucide-react";
import { PhMobileInput } from "@/components/ph-mobile-input";
import {
  profileUpdateSchema,
  type ProfileUpdateInput,
} from "@/lib/validations/requests";
import {
  FULL_NAME_MAX_LENGTH,
  normalizeFullName,
  sanitizeFullNameInput,
} from "@/lib/utils/name";
import { normalizePhMobileToE164 } from "@/lib/utils/phone";
import { updateProfileAction } from "@/lib/actions/requests";

interface ProfileFormProps {
  initialFullName: string;
  initialContactNumber: string;
  email: string;
}

export function ProfileForm({
  initialFullName,
  initialContactNumber,
  email,
}: ProfileFormProps): React.ReactElement {
  const router = useRouter();
  const [status, setStatus] = React.useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const form = useForm<ProfileUpdateInput>({
    resolver: zodResolver(profileUpdateSchema),
    defaultValues: {
      fullName: initialFullName,
      contactNumber: normalizePhMobileToE164(initialContactNumber),
    },
  });

  const onSubmit = async (values: ProfileUpdateInput) => {
    setStatus(null);
    const res = await updateProfileAction(values);
    if (!res.success) {
      setStatus({ type: "error", message: res.message });
      return;
    }
    setStatus({ type: "success", message: res.message });
    router.refresh();
  };

  return (
    <form
      onSubmit={form.handleSubmit(onSubmit)}
      noValidate
      className="space-y-4 rounded-lg border border-border bg-card p-6"
    >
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

      <div className="space-y-1.5">
        <label htmlFor="profile-email" className="block text-xs font-semibold">
          Email Address (Verified)
        </label>
        <input
          id="profile-email"
          type="email"
          value={email}
          disabled
          className="w-full rounded-lg border border-border bg-muted px-3 py-2 text-sm text-muted-foreground"
        />
      </div>

      <div className="space-y-1.5">
        <label htmlFor="profile-fullname" className="block text-xs font-semibold">
          Full Name
        </label>
        <Controller
          control={form.control}
          name="fullName"
          render={({ field }) => (
            <input
              id="profile-fullname"
              name="fullName"
              type="text"
              autoComplete="name"
              maxLength={FULL_NAME_MAX_LENGTH}
              value={field.value ?? ""}
              onChange={(event) => {
                field.onChange(sanitizeFullNameInput(event.target.value));
              }}
              onBlur={() => {
                field.onChange(normalizeFullName(field.value ?? ""));
                field.onBlur();
              }}
              aria-invalid={Boolean(form.formState.errors.fullName)}
              aria-describedby={
                form.formState.errors.fullName
                  ? "profile-fullname-error profile-fullname-help"
                  : "profile-fullname-help"
              }
              className="min-h-11 w-full rounded-lg border border-input bg-background px-3 py-2 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:text-sm"
            />
          )}
        />
        <p id="profile-fullname-help" className="text-xs text-muted-foreground">
          Letters, spaces, periods (.), hyphens (-), and apostrophes (&apos;) only.
        </p>
        {form.formState.errors.fullName && (
          <p id="profile-fullname-error" className="text-xs text-destructive">
            {form.formState.errors.fullName.message}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <label htmlFor="profile-contact" className="block text-xs font-semibold">
          Mobile Number <span className="font-normal text-muted-foreground">(Optional, PH +63)</span>
        </label>
        <Controller
          control={form.control}
          name="contactNumber"
          render={({ field }) => (
            <PhMobileInput
              id="profile-contact"
              name="contactNumber"
              value={field.value ?? ""}
              onChange={field.onChange}
              onBlur={field.onBlur}
              placeholder="9171234567"
              enterKeyHint="done"
              ariaInvalid={Boolean(form.formState.errors.contactNumber)}
              ariaDescribedBy={
                form.formState.errors.contactNumber
                  ? "profile-contact-error profile-contact-help"
                  : "profile-contact-help"
              }
            />
          )}
        />
        <p id="profile-contact-help" className="text-xs text-muted-foreground">
          Enter 10 digits starting with 9 (numbers only, automatically prefixed with +63).
        </p>
        {form.formState.errors.contactNumber && (
          <p id="profile-contact-error" className="text-xs text-destructive">
            {form.formState.errors.contactNumber.message}
          </p>
        )}
      </div>

      <button
        type="submit"
        disabled={form.formState.isSubmitting}
        className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-xs transition-opacity hover:opacity-90 disabled:opacity-60"
      >
        {form.formState.isSubmitting && (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        )}
        <span>{form.formState.isSubmitting ? "Saving..." : "Save Profile"}</span>
      </button>
    </form>
  );
}

