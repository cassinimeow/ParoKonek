"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Controller, useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  ArrowLeft,
  Loader2,
  Plus,
  Trash2,
} from "lucide-react";
import { DatePickerField } from "@/components/date-picker-field";
import {
  INTENTION_TYPES,
  MAX_MASS_INTENTION_ITEMS,
  MAX_MASS_INTENTION_NOTES_CHARS,
  massIntentionBatchSchema,
  type MassIntentionBatchInput,
  type MassIntentionItemInput,
} from "@/lib/validations/requests";
import {
  submitMassIntentionAction,
} from "@/lib/actions/requests";
import { sanitizeMultiPersonNameInput } from "@/lib/utils/name";
import { addCalendarDaysIso, getIsoDayOfWeek } from "@/lib/utils/scheduling";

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
  closedDatesMap?: Record<string, string>;
}

function formatTime12h(time24: string): string {
  const [hStr, mStr] = time24.split(":");
  const h = Number(hStr);
  const suffix = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${mStr} ${suffix}`;
}

function findFirstAvailableMassDate(
  minDateIso: string,
  schedules: MassScheduleOption[],
  closedDatesMap: Record<string, string>
): string {
  const allowedDows = new Set(schedules.map((s) => s.day_of_week));
  if (allowedDows.size === 0) return minDateIso;

  let cursor = minDateIso;
  for (let i = 0; i < 60; i += 1) {
    const dow = getIsoDayOfWeek(cursor);
    if (dow !== null && allowedDows.has(dow) && !(cursor in closedDatesMap)) {
      return cursor;
    }
    cursor = addCalendarDaysIso(cursor, 1);
  }
  return minDateIso;
}

function getDefaultScheduleIdForDate(
  dateIso: string,
  schedules: MassScheduleOption[]
): string {
  const dow = getIsoDayOfWeek(dateIso);
  if (dow === null) return "";
  return schedules.find((s) => s.day_of_week === dow)?.id ?? "";
}

export function MassIntentionForm({
  schedules,
  minDateIso,
  leadDays = 2,
  closedDatesMap = {},
}: MassIntentionFormProps): React.ReactElement {
  const router = useRouter();
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [isRedirecting, setIsRedirecting] = React.useState(false);
  const redirectTimerRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    return () => {
      if (redirectTimerRef.current !== null) {
        window.clearTimeout(redirectTimerRef.current);
      }
    };
  }, []);

  const allowedDaysOfWeek = React.useMemo(
    () => Array.from(new Set(schedules.map((s) => s.day_of_week))),
    [schedules]
  );

  const initialDate = React.useMemo(
    () => findFirstAvailableMassDate(minDateIso, schedules, closedDatesMap),
    [minDateIso, schedules, closedDatesMap]
  );

  const createEmptyItem = React.useCallback((): MassIntentionItemInput => {
    return {
      intentionType: "thanksgiving",
      intentionNames: "",
      massDate: initialDate,
      massScheduleId: getDefaultScheduleIdForDate(initialDate, schedules),
      additionalNotes: "",
    };
  }, [initialDate, schedules]);

  const form = useForm<MassIntentionBatchInput>({
    resolver: zodResolver(massIntentionBatchSchema),
    defaultValues: {
      items: [createEmptyItem()],
    },
  });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "items",
  });

  const watchedItems = form.watch("items");

  const hasAnyUnavailableSlot = watchedItems.some((item) => {
    const dow = item?.massDate ? getIsoDayOfWeek(item.massDate) : null;
    if (dow === null) return true;
    const matching = schedules.filter((s) => s.day_of_week === dow);
    return matching.length === 0;
  });

  const handleAddIntention = () => {
    if (fields.length >= MAX_MASS_INTENTION_ITEMS) return;
    append(createEmptyItem());
  };

  const onSubmit = async (values: MassIntentionBatchInput) => {
    setServerError(null);
    try {
      const result = await submitMassIntentionAction(values);
      if (!result.success) {
        setServerError(result.message);
        return;
      }

      setIsRedirecting(true);
      router.replace("/ticket?submitted=1");
      if (redirectTimerRef.current !== null) {
        window.clearTimeout(redirectTimerRef.current);
      }
      redirectTimerRef.current = window.setTimeout(() => {
        if (window.location.pathname !== "/ticket") {
          window.location.assign("/ticket?submitted=1");
        }
      }, 1500);
    } catch {
      setIsRedirecting(false);
      setServerError(
        "Could not submit your Mass Intention request right now. Please try again."
      );
    }
  };

  const isBusy = form.formState.isSubmitting || isRedirecting;
  const [confirmRemoveIdx, setConfirmRemoveIdx] = React.useState<number | null>(null);
  const rootItemsError =
    form.formState.errors.items && "message" in form.formState.errors.items
      ? form.formState.errors.items.message
      : undefined;

  return (
    <form
      onSubmit={form.handleSubmit(onSubmit)}
      noValidate
      data-submitting={isBusy ? "true" : undefined}
      className="space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <Link
          href="/services"
          className="inline-flex min-h-9 items-center gap-1.5 font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to Services</span>
        </Link>
        <span>
          Fields marked <span className="text-destructive">*</span> are required
          {" · "}Applicable Mass offerings are settled at the counter
        </span>
      </div>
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

      {rootItemsError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-destructive/40 bg-destructive/10 p-3.5 text-xs text-foreground"
        >
          <AlertCircle
            className="mt-0.5 h-4 w-4 shrink-0 text-destructive"
            aria-hidden="true"
          />
          <span>{rootItemsError}</span>
        </div>
      )}

      <div className="space-y-4">
        {fields.map((field, index) => {
          const currentItem = watchedItems[index];
          const selectedDate = currentItem?.massDate ?? "";
          const dow = selectedDate ? (getIsoDayOfWeek(selectedDate) ?? -1) : -1;
          const matchingSchedules = schedules.filter(
            (s) => s.day_of_week === dow
          );
          const notesValue = currentItem?.additionalNotes ?? "";
          const notesCount = notesValue.length;
          const itemErrors = form.formState.errors.items?.[index];

          return (
            <section
              key={field.id}
              aria-label={`Mass Intention Entry ${index + 1}`}
              className="space-y-4 rounded-lg border border-border bg-card p-5 sm:p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-md bg-brand px-2 font-mono text-xs font-bold text-brand-foreground">
                    {index + 1}
                  </span>
                  <h2 className="font-display text-base font-bold text-foreground">
                    {fields.length > 1
                      ? `Mass Intention #${index + 1}`
                      : "Mass Intention Details"}
                  </h2>
                </div>

                {fields.length > 1 &&
                  (confirmRemoveIdx === index ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          remove(index);
                          setConfirmRemoveIdx(null);
                        }}
                        className="inline-flex min-h-8 items-center rounded-md bg-destructive px-2.5 py-1 text-xs font-semibold text-destructive-foreground transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-ring"
                      >
                        Confirm Remove
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmRemoveIdx(null)}
                        className="inline-flex min-h-8 items-center rounded-md border border-border bg-background px-2.5 py-1 text-xs font-medium text-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
                      >
                        Keep
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        const hasTypedContent = Boolean(
                          currentItem?.intentionNames?.trim() ||
                            currentItem?.additionalNotes?.trim()
                        );
                        if (hasTypedContent) {
                          setConfirmRemoveIdx(index);
                        } else {
                          remove(index);
                        }
                      }}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-1 text-xs font-semibold text-destructive transition-colors hover:bg-destructive/10 focus-visible:outline-2 focus-visible:outline-ring"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Remove</span>
                    </button>
                  ))}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <label
                    htmlFor={`items-${index}-intentionType`}
                    className="block text-xs font-semibold"
                  >
                    Intention Type{" "}
                    <span className="text-destructive" aria-hidden="true">
                      *
                    </span>
                  </label>
                  <select
                    id={`items-${index}-intentionType`}
                    required
                    {...form.register(`items.${index}.intentionType`)}
                    className="min-h-11 w-full rounded-lg border border-input bg-background px-3 py-2 text-base text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:text-sm"
                  >
                    {INTENTION_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <label
                    htmlFor={`items-${index}-intentionNames`}
                    className="block text-xs font-semibold"
                  >
                    Name(s) to Include in this Mass Intention{" "}
                    <span className="text-destructive" aria-hidden="true">*</span>
                  </label>
                  {(() => {
                    const reg = form.register(`items.${index}.intentionNames`);
                    return (
                      <textarea
                        id={`items-${index}-intentionNames`}
                        rows={2}
                        required
                        placeholder="e.g., + Juan Dela Cruz, + Maria Dela Cruz (for departed souls) or Thanksgiving of Santos Family"
                        {...reg}
                        onChange={(event) => {
                          const cleaned = sanitizeMultiPersonNameInput(
                            event.target.value
                          );
                          if (cleaned !== event.target.value) {
                            event.target.value = cleaned;
                          }
                          return reg.onChange(event);
                        }}
                        aria-invalid={
                          Boolean(itemErrors?.intentionNames) || undefined
                        }
                        aria-describedby={
                          itemErrors?.intentionNames
                            ? `items-${index}-intentionNames-error`
                            : undefined
                        }
                        className={`w-full rounded-lg border bg-background px-3 py-2 text-base text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:text-sm ${
                          itemErrors?.intentionNames
                            ? "border-destructive"
                            : "border-input"
                        }`}
                      />
                    );
                  })()}
                  {itemErrors?.intentionNames && (
                    <p
                      id={`items-${index}-intentionNames-error`}
                      className="text-xs text-destructive"
                    >
                      {itemErrors.intentionNames.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor={`items-${index}-massDate`}
                    className="block text-xs font-semibold"
                  >
                    Preferred Mass Date (At least {leadDays} day
                    {leadDays === 1 ? "" : "s"} ahead){" "}
                    <span className="text-destructive" aria-hidden="true">
                      *
                    </span>
                  </label>
                  <Controller
                    control={form.control}
                    name={`items.${index}.massDate`}
                    render={({ field: dateField }) => (
                      <DatePickerField
                        id={`items-${index}-massDate`}
                        name={`items.${index}.massDate`}
                        value={dateField.value}
                        minDateIso={minDateIso}
                        disabledDates={closedDatesMap}
                        allowedDaysOfWeek={allowedDaysOfWeek}
                        placeholder="Choose a Mass date"
                        ariaInvalid={Boolean(itemErrors?.massDate)}
                        onBlur={dateField.onBlur}
                        onChange={(nextIso) => {
                          dateField.onChange(nextIso);
                          const nextDow = getIsoDayOfWeek(nextIso);
                          const nextMatching =
                            nextDow === null
                              ? []
                              : schedules.filter(
                                  (s) => s.day_of_week === nextDow
                                );
                          const currentScheduleId = form.getValues(
                            `items.${index}.massScheduleId`
                          );
                          if (
                            nextMatching.length > 0 &&
                            !nextMatching.some((s) => s.id === currentScheduleId)
                          ) {
                            form.setValue(
                              `items.${index}.massScheduleId`,
                              nextMatching[0].id,
                              { shouldValidate: true }
                            );
                          } else if (nextMatching.length === 0) {
                            form.setValue(`items.${index}.massScheduleId`, "", {
                              shouldValidate: true,
                            });
                          }
                        }}
                      />
                    )}
                  />
                  {itemErrors?.massDate && (
                    <p className="text-xs text-destructive">
                      {itemErrors.massDate.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor={`items-${index}-massScheduleId`}
                    className="block text-xs font-semibold"
                  >
                    Mass Schedule{" "}
                    <span className="text-destructive" aria-hidden="true">
                      *
                    </span>
                  </label>
                  <select
                    id={`items-${index}-massScheduleId`}
                    required
                    {...form.register(`items.${index}.massScheduleId`)}
                    aria-invalid={Boolean(itemErrors?.massScheduleId) || undefined}
                    className={`min-h-11 w-full rounded-lg border bg-background px-3 py-2 text-base text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:text-sm ${
                      itemErrors?.massScheduleId
                        ? "border-destructive"
                        : "border-input"
                    }`}
                  >
                    {matchingSchedules.length > 0 ? (
                      matchingSchedules.map((slot) => (
                        <option key={slot.id} value={slot.id}>
                          {formatTime12h(slot.mass_time)} — {slot.label} (
                          {slot.intention_capacity} slots per Mass)
                        </option>
                      ))
                    ) : (
                      <option value="">
                        No mass schedules available for this date
                      </option>
                    )}
                  </select>
                  {itemErrors?.massScheduleId && (
                    <p className="text-xs text-destructive">
                      {itemErrors.massScheduleId.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor={`items-${index}-additionalNotes`}
                      className="block text-xs font-semibold"
                    >
                      Additional Notes{" "}
                      <span className="font-normal text-muted-foreground">
                        (Optional)
                      </span>
                    </label>
                    <span
                      id={`items-${index}-notes-counter`}
                      aria-live={
                        notesCount >= MAX_MASS_INTENTION_NOTES_CHARS - 20
                          ? "polite"
                          : "off"
                      }
                      className={`text-xs font-medium tabular-nums ${
                        notesCount >= MAX_MASS_INTENTION_NOTES_CHARS
                          ? "text-destructive"
                          : notesCount >= MAX_MASS_INTENTION_NOTES_CHARS - 20
                          ? "text-warning"
                          : "text-muted-foreground"
                      }`}
                    >
                      {notesCount}/{MAX_MASS_INTENTION_NOTES_CHARS}
                    </span>
                  </div>
                  <input
                    id={`items-${index}-additionalNotes`}
                    type="text"
                    maxLength={MAX_MASS_INTENTION_NOTES_CHARS}
                    placeholder="Short note for the parish office (max 150 characters)"
                    aria-describedby={`items-${index}-notes-counter`}
                    aria-invalid={Boolean(itemErrors?.additionalNotes) || undefined}
                    {...form.register(`items.${index}.additionalNotes`)}
                    className={`min-h-11 w-full rounded-lg border bg-background px-3 py-2 text-base text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:text-sm ${
                      itemErrors?.additionalNotes
                        ? "border-destructive"
                        : "border-input"
                    }`}
                  />
                  {itemErrors?.additionalNotes && (
                    <p className="text-xs text-destructive">
                      {itemErrors.additionalNotes.message}
                    </p>
                  )}
                </div>
              </div>
            </section>
          );
        })}
      </div>

      {/* Add Another Intention + Submit Card */}
      <div className="space-y-4 rounded-lg border border-border bg-card p-5 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-0.5">
            <p className="text-xs font-semibold text-foreground">
              Need to offer another intention?
            </p>
            <p className="text-xs text-muted-foreground">
              Add up to {MAX_MASS_INTENTION_ITEMS} intentions with individual
              dates &amp; Mass schedules under one reference number and QR
              ticket.
            </p>
          </div>
          <button
            type="button"
            onClick={handleAddIntention}
            disabled={fields.length >= MAX_MASS_INTENTION_ITEMS}
            className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-primary/40 bg-secondary px-3.5 py-2 text-xs font-semibold text-secondary-foreground transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>
              Add Another Mass Intention ({fields.length}/
              {MAX_MASS_INTENTION_ITEMS})
            </span>
          </button>
        </div>

        <button
          type="submit"
          disabled={isBusy || hasAnyUnavailableSlot}
          className="pk-press inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-xs hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60"
        >
          {isBusy && (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          )}
          <span>
            {isRedirecting
              ? "Redirecting to My Ticket..."
              : form.formState.isSubmitting
              ? "Submitting Mass Intention..."
              : fields.length > 1
              ? `Submit ${fields.length} Mass Intentions`
              : "Submit Mass Intention"}
          </span>
        </button>
      </div>
    </form>
  );
}
