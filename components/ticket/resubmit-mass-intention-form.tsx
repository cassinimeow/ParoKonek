"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Controller, useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertCircle, Loader2, Plus, Send, Trash2 } from "lucide-react";
import { DatePickerField } from "@/components/date-picker-field";
import type { MassScheduleOption } from "@/components/services/mass-intention-form";
import { resubmitReturnedMassIntentionAction } from "@/lib/actions/requests";
import { format24hTimeTo12h } from "@/lib/utils/requests-display";
import { sanitizeMultiPersonNameInput } from "@/lib/utils/name";
import { addCalendarDaysIso, getIsoDayOfWeek } from "@/lib/utils/scheduling";
import {
  INTENTION_TYPES,
  MAX_MASS_INTENTION_ITEMS,
  MAX_MASS_INTENTION_NOTES_CHARS,
  massIntentionBatchSchema,
  type MassIntentionBatchInput,
  type MassIntentionItemInput,
} from "@/lib/validations/requests";

export interface InitialMassIntentionEntry {
  intentionType: string;
  intentionNames: string;
  massDate: string;
  massScheduleId: string;
  additionalNotes: string;
}

interface ResubmitMassIntentionFormProps {
  requestId: string;
  initialEntries: InitialMassIntentionEntry[];
  schedules: MassScheduleOption[];
  minDateIso: string;
  leadDays?: number;
  closedDatesMap?: Record<string, string>;
}

const VALID_INTENTION_SET = new Set<string>(
  INTENTION_TYPES.map((t) => t.value)
);

function normalizeIntentionType(
  raw: string
): MassIntentionItemInput["intentionType"] {
  if (VALID_INTENTION_SET.has(raw)) {
    return raw as MassIntentionItemInput["intentionType"];
  }
  return "special_intention";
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

export function ResubmitMassIntentionForm({
  requestId,
  initialEntries,
  schedules,
  minDateIso,
  leadDays = 2,
  closedDatesMap = {},
}: ResubmitMassIntentionFormProps): React.ReactElement {
  const router = useRouter();
  const [serverError, setServerError] = React.useState<string | null>(null);

  const allowedDaysOfWeek = React.useMemo(
    () => Array.from(new Set(schedules.map((s) => s.day_of_week))),
    [schedules]
  );

  const fallbackDate = React.useMemo(
    () => findFirstAvailableMassDate(minDateIso, schedules, closedDatesMap),
    [minDateIso, schedules, closedDatesMap]
  );

  const defaultItems = React.useMemo<MassIntentionItemInput[]>(() => {
    if (initialEntries.length === 0) {
      return [
        {
          intentionType: "thanksgiving",
          intentionNames: "",
          massDate: fallbackDate,
          massScheduleId: getDefaultScheduleIdForDate(fallbackDate, schedules),
          additionalNotes: "",
        },
      ];
    }

    return initialEntries.map((entry) => {
      const dateToUse =
        entry.massDate && entry.massDate >= minDateIso
          ? entry.massDate
          : fallbackDate;
      const dow = getIsoDayOfWeek(dateToUse);
      const matching =
        dow === null ? [] : schedules.filter((s) => s.day_of_week === dow);
      const validScheduleId = matching.some(
        (s) => s.id === entry.massScheduleId
      )
        ? entry.massScheduleId
        : (matching[0]?.id ?? "");

      return {
        intentionType: normalizeIntentionType(entry.intentionType),
        intentionNames: entry.intentionNames === "—" ? "" : entry.intentionNames,
        massDate: dateToUse,
        massScheduleId: validScheduleId,
        additionalNotes: entry.additionalNotes.slice(
          0,
          MAX_MASS_INTENTION_NOTES_CHARS
        ),
      };
    });
  }, [initialEntries, minDateIso, fallbackDate, schedules]);

  const form = useForm<MassIntentionBatchInput>({
    resolver: zodResolver(massIntentionBatchSchema),
    defaultValues: {
      items: defaultItems,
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
    return !schedules.some((s) => s.day_of_week === dow);
  });

  const handleAddIntention = () => {
    if (fields.length >= MAX_MASS_INTENTION_ITEMS) return;
    append({
      intentionType: "thanksgiving",
      intentionNames: "",
      massDate: fallbackDate,
      massScheduleId: getDefaultScheduleIdForDate(fallbackDate, schedules),
      additionalNotes: "",
    });
  };

  const onSubmit = async (values: MassIntentionBatchInput) => {
    setServerError(null);
    const res = await resubmitReturnedMassIntentionAction({
      requestId,
      items: values.items,
    });

    if (!res.success) {
      setServerError(res.message);
      return;
    }

    router.refresh();
  };

  return (
    <form
      onSubmit={form.handleSubmit(onSubmit)}
      noValidate
      className="space-y-4 rounded-xl border border-warning/40 bg-warning/10 p-4 sm:p-5"
    >
      <div className="space-y-1">
        <p className="text-xs font-bold text-warning">
          Action Needed: Update &amp; Resubmit Mass Intention
        </p>
        <p className="text-xs text-muted-foreground">
          No document upload is required for Mass Intentions. Review the staff
          remarks above, update your intention details or schedule below, and
          resubmit.
        </p>
      </div>

      {serverError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-foreground"
        >
          <AlertCircle
            className="mt-0.5 h-4 w-4 shrink-0 text-destructive"
            aria-hidden="true"
          />
          <span>{serverError}</span>
        </div>
      )}

      <div className="space-y-3">
        {fields.map((field, index) => {
          const currentItem = watchedItems[index];
          const selectedDate = currentItem?.massDate ?? "";
          const dow = selectedDate ? (getIsoDayOfWeek(selectedDate) ?? -1) : -1;
          const matchingSchedules = schedules.filter(
            (s) => s.day_of_week === dow
          );
          const notesCount = (currentItem?.additionalNotes ?? "").length;
          const itemErrors = form.formState.errors.items?.[index];
          const prefixId = `resubmit-${requestId}-${index}`;

          return (
            <div
              key={field.id}
              className="space-y-3 rounded-lg border border-border bg-card p-4 shadow-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2">
                <span className="text-xs font-bold text-foreground">
                  {fields.length > 1
                    ? `Mass Intention #${index + 1}`
                    : "Mass Intention Details"}
                </span>

                {fields.length > 1 && (
                  <button
                    type="button"
                    onClick={() => remove(index)}
                    className="inline-flex min-h-8 items-center gap-1 rounded-md border border-border bg-background px-2.5 py-1 text-xs font-semibold text-destructive transition-colors hover:bg-destructive/10 focus-visible:outline-2 focus-visible:outline-ring"
                  >
                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                    <span>Remove</span>
                  </button>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1 sm:col-span-2">
                  <label
                    htmlFor={`${prefixId}-intentionType`}
                    className="block text-xs font-semibold text-foreground"
                  >
                    Intention Type{" "}
                    <span className="text-destructive" aria-hidden="true">
                      *
                    </span>
                  </label>
                  <select
                    id={`${prefixId}-intentionType`}
                    required
                    {...form.register(`items.${index}.intentionType`)}
                    className="min-h-10 w-full rounded-lg border border-input bg-background px-3 py-1.5 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  >
                    {INTENTION_TYPES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1 sm:col-span-2">
                  <label
                    htmlFor={`${prefixId}-intentionNames`}
                    className="block text-xs font-semibold text-foreground"
                  >
                    Name(s) to Include in this Mass Intention{" "}
                    <span className="text-destructive" aria-hidden="true">
                      *
                    </span>
                  </label>
                  {(() => {
                    const reg = form.register(`items.${index}.intentionNames`);
                    return (
                      <textarea
                        id={`${prefixId}-intentionNames`}
                        rows={2}
                        required
                        aria-invalid={
                          Boolean(itemErrors?.intentionNames) || undefined
                        }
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
                        className={`w-full rounded-lg border bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                          itemErrors?.intentionNames
                            ? "border-destructive"
                            : "border-input"
                        }`}
                      />
                    );
                  })()}
                  {itemErrors?.intentionNames && (
                    <p className="text-xs text-destructive">
                      {itemErrors.intentionNames.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor={`${prefixId}-massDate`}
                    className="block text-xs font-semibold text-foreground"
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
                        id={`${prefixId}-massDate`}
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

                <div className="space-y-1">
                  <label
                    htmlFor={`${prefixId}-massScheduleId`}
                    className="block text-xs font-semibold text-foreground"
                  >
                    Mass Schedule{" "}
                    <span className="text-destructive" aria-hidden="true">
                      *
                    </span>
                  </label>
                  <select
                    id={`${prefixId}-massScheduleId`}
                    required
                    aria-invalid={Boolean(itemErrors?.massScheduleId) || undefined}
                    {...form.register(`items.${index}.massScheduleId`)}
                    className={`min-h-11 w-full rounded-lg border bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${
                      itemErrors?.massScheduleId
                        ? "border-destructive"
                        : "border-input"
                    }`}
                  >
                    {matchingSchedules.length > 0 ? (
                      matchingSchedules.map((slot) => (
                        <option key={slot.id} value={slot.id}>
                          {format24hTimeTo12h(slot.mass_time)} — {slot.label}{" "}
                          (max {slot.intention_capacity} intentions)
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

                <div className="space-y-1 sm:col-span-2">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor={`${prefixId}-additionalNotes`}
                      className="block text-xs font-semibold text-foreground"
                    >
                      Additional Notes{" "}
                      <span className="font-normal text-muted-foreground">
                        (Optional)
                      </span>
                    </label>
                    <span
                      id={`${prefixId}-notes-counter`}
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
                    id={`${prefixId}-additionalNotes`}
                    type="text"
                    maxLength={MAX_MASS_INTENTION_NOTES_CHARS}
                    placeholder="Short note for the parish office (max 150 characters)"
                    aria-describedby={`${prefixId}-notes-counter`}
                    {...form.register(`items.${index}.additionalNotes`)}
                    className="min-h-10 w-full rounded-lg border border-input bg-background px-3 py-1.5 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                  />
                  {itemErrors?.additionalNotes && (
                    <p className="text-xs text-destructive">
                      {itemErrors.additionalNotes.message}
                    </p>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <button
          type="button"
          onClick={handleAddIntention}
          disabled={fields.length >= MAX_MASS_INTENTION_ITEMS}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-ring"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>
            Add Another Intention ({fields.length}/{MAX_MASS_INTENTION_ITEMS})
          </span>
        </button>

        <button
          type="submit"
          disabled={form.formState.isSubmitting || hasAnyUnavailableSlot}
          className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-xs transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60"
        >
          {form.formState.isSubmitting ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>
            {form.formState.isSubmitting
              ? "Resubmitting..."
              : "Save Corrections & Resubmit"}
          </span>
        </button>
      </div>
    </form>
  );
}
