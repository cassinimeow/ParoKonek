"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { CheckCircle2, AlertCircle, Loader2 } from "lucide-react";
import {
  profileUpdateSchema,
  type ProfileUpdateInput,
} from "@/lib/validations/requests";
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
      contactNumber: initialContactNumber,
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
      className="space-y-4 rounded-xl border border-border bg-card p-6 shadow-xs"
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
        <input
          id="profile-fullname"
          type="text"
          {...form.register("fullName")}
          className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        />
        {form.formState.errors.fullName && (
          <p className="text-xs text-destructive">
            {form.formState.errors.fullName.message}
          </p>
        )}
      </div>

      <div className="space-y-1.5">
        <label htmlFor="profile-contact" className="block text-xs font-semibold">
          Mobile Number <span className="font-normal text-muted-foreground">(Optional)</span>
        </label>
        <input
          id="profile-contact"
          type="tel"
          placeholder="09171234567"
          {...form.register("contactNumber")}
          className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        />
        {form.formState.errors.contactNumber && (
          <p className="text-xs text-destructive">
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

