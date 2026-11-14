"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, Calendar, Loader2 } from "lucide-react";
import {
  INTENTION_TYPES,
  massIntentionSchema,
  type MassIntentionInput,
} from "@/lib/validations/requests";
import { submitMassIntentionAction } from "@/lib/actions/requests";
import { getIsoDayOfWeek } from "@/lib/utils/scheduling";

export interface MassScheduleOption {
  id: string;
  day_of_week: number;
  mass_time: string;
  label: string;
  language: string;
  intention_capacity: number;
}

interface MassIntentionFormProps {
  schedules: MassScheduleOption[];
  minDateIso: string;
  leadDays?: number;
}

function formatTime12h(time24: string): string {
  const [hStr, mStr] = time24.split(":");
  const h = Number(hStr);
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${mStr} ${suffix}`;
}

export function MassIntentionForm({
  schedules,
  minDateIso,
  leadDays = 2,
}: MassIntentionFormProps): React.ReactElement {
  const router = useRouter();
  const [serverError, setServerError] = React.useState<string | null>(null);

  const form = useForm<MassIntentionInput>({
    resolver: zodResolver(massIntentionSchema),
    defaultValues: {
      intentionType: "thanksgiving",
      intentionNames: "",
      massDate: minDateIso,
      massScheduleId: "",
      additionalNotes: "",
    },
  });

  const selectedDate = form.watch("massDate");

  const dayOfWeek = React.useMemo(() => {
    if (!selectedDate) return -1;
    return getIsoDayOfWeek(selectedDate) ?? -1;
  }, [selectedDate]);

  const matchingSchedules = React.useMemo(
    () => schedules.filter((s) => s.day_of_week === dayOfWeek),
    [schedules, dayOfWeek]
  );

  React.useEffect(() => {
    const currentId = form.getValues("massScheduleId");
    if (
      matchingSchedules.length > 0 &&
      !matchingSchedules.some((s) => s.id === currentId)
    ) {
      form.setValue("massScheduleId", matchingSchedules[0].id);
    } else if (matchingSchedules.length === 0) {
      form.setValue("massScheduleId", "");
    }
  }, [matchingSchedules, form]);

  const onSubmit = async (values: MassIntentionInput) => {
    setServerError(null);
    const result = await submitMassIntentionAction(values);
    if (!result.success) {
      setServerError(result.message);
      return;
    }

    router.push("/ticket?submitted=1");
    router.refresh();
  };

  return (
    <form
      onSubmit={form.handleSubmit(onSubmit)}
      noValidate
      className="space-y-5 rounded-xl border border-border bg-card p-6 shadow-xs"
    >
      {serverError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-destructive/40 bg-destructive/10 p-3.5 text-xs text-foreground"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" aria-hidden="true" />
          <span>{serverError}</span>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5 sm:col-span-2">
          <label htmlFor="intentionType" className="block text-xs font-semibold">
            Intention Type
          </label>
          <select
            id="intentionType"
            {...form.register("intentionType")}
            className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {INTENTION_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5 sm:col-span-2">
          <label htmlFor="intentionNames" className="block text-xs font-semibold">
            Name(s) to Include in the Mass Intention
          </label>
          <textarea
            id="intentionNames"
            rows={3}
            placeholder="e.g., + Juan Dela Cruz, + Maria Dela Cruz (for departed souls) or Thanksgiving of Santos Family"
            {...form.register("intentionNames")}
            className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          />
          {form.formState.errors.intentionNames && (
            <p className="text-xs text-destructive">
              {form.formState.errors.intentionNames.message}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="massDate" className="block text-xs font-semibold">
            Preferred Mass Date (At least {leadDays} day{leadDays === 1 ? "" : "s"} ahead)
          </label>
          <div className="relative">
            <Calendar
              className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              id="massDate"
              type="date"
              min={minDateIso}
              {...form.register("massDate")}
              className="w-full rounded-lg border border-input bg-background py-2 pl-9 pr-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            />
          </div>
          {form.formState.errors.massDate && (
            <p className="text-xs text-destructive">
              {form.formState.errors.massDate.message}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="massScheduleId" className="block text-xs font-semibold">
            Mass Schedule
          </label>
          <select
            id="massScheduleId"
            {...form.register("massScheduleId")}
            className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            {matchingSchedules.length > 0 ? (
              matchingSchedules.map((slot) => (
                <option key={slot.id} value={slot.id}>
                  {formatTime12h(slot.mass_time)} — {slot.label} (max{" "}
                  {slot.intention_capacity} intentions)
                </option>
              ))
            ) : (
              <option value="">No mass schedules available for this date</option>
            )}
          </select>
          {form.formState.errors.massScheduleId && (
            <p className="text-xs text-destructive">
              {form.formState.errors.massScheduleId.message}
            </p>
          )}
        </div>

        <div className="space-y-1.5 sm:col-span-2">
          <label htmlFor="additionalNotes" className="block text-xs font-semibold">
            Additional Notes <span className="font-normal text-muted-foreground">(Optional)</span>
          </label>
          <input
            id="additionalNotes"
            type="text"
            placeholder="Any special note for the parish office"
            {...form.register("additionalNotes")}
            className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          />
        </div>
      </div>

      <button
        type="submit"
        disabled={form.formState.isSubmitting || matchingSchedules.length === 0}
        className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-xs transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60"
      >
        {form.formState.isSubmitting && (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        )}
        <span>
          {form.formState.isSubmitting ? "Submitting Intention..." : "Submit Mass Intention"}
        </span>
      </button>
    </form>
  );
}

