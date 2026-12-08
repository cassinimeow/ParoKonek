"use client";

import * as React from "react";
import {
  Controller,
  type FieldErrors,
  type Resolver,
  type UseFormReturn,
} from "react-hook-form";
import { DatePickerField } from "@/components/date-picker-field";
import { PurposeSelectField } from "@/components/purpose-select-field";
import type { CertificateServiceType } from "@/lib/actions/requests";
import {
  sanitizeFullNameInput,
  sanitizeMultiPersonNameInput,
} from "@/lib/utils/name";
import {
  getCertificateBatchSchema,
  NO_RECORD_SCOPE_OPTIONS,
  PERMISSION_SACRAMENT_OPTIONS,
  type CertificateFormEntry,
} from "@/lib/validations/requests";

export interface CertificateBatchFormValues {
  entries: CertificateFormEntry[];
}

export function createCertificateBatchResolver(
  serviceType: CertificateServiceType
): Resolver<CertificateBatchFormValues> {
  const batchSchema = getCertificateBatchSchema(serviceType);
  return async (values) => {
    const parsed = batchSchema.safeParse(values);
    if (parsed.success) {
      const mergedEntries: CertificateFormEntry[] = values.entries.map(
        (entry, idx) => ({
          ...entry,
          ...(parsed.data.entries[idx] ?? {}),
        })
      );
      return { values: { entries: mergedEntries }, errors: {} };
    }

    const entryErrors: Array<Record<string, { type: string; message: string }>> =
      [];
    let rootError: { type: string; message: string } | undefined;

    for (const issue of parsed.error.issues) {
      const [rootKey, indexKey, fieldKey] = issue.path;
      if (
        rootKey === "entries" &&
        typeof indexKey === "number" &&
        typeof fieldKey === "string"
      ) {
        entryErrors[indexKey] ??= {};
        if (!(fieldKey in entryErrors[indexKey])) {
          entryErrors[indexKey][fieldKey] = {
            type: issue.code,
            message: issue.message,
          };
        }
      } else if (rootKey === "entries" && !rootError) {
        rootError = { type: issue.code, message: issue.message };
      }
    }

    const formErrors: FieldErrors<CertificateBatchFormValues> = {};
    if (entryErrors.length > 0 || rootError) {
      formErrors.entries =
        (entryErrors.length > 0
          ? entryErrors
          : rootError) as FieldErrors<CertificateBatchFormValues>["entries"];
    }
    const emptyValues: Record<string, never> = {};
    return { values: emptyValues, errors: formErrors };
  };
}

interface CertificateEntryFieldsProps {
  form: UseFormReturn<CertificateBatchFormValues>;
  index: number;
  serviceType: CertificateServiceType;
  todayIso: string;
  idPrefix: string;
  errors?: FieldErrors<CertificateFormEntry>;
  disabled?: boolean;
}

function RequiredMark(): React.ReactElement {
  return (
    <span className="text-destructive" aria-hidden="true">
      *
    </span>
  );
}

/**
 * Shared form fields for a single entry inside any of the 6 parish certificate
 * forms (used by both `/services/[slug]` multi-entry submission and `/ticket`
 * returned-request editing).
 */
export function CertificateEntryFields({
  form,
  index,
  serviceType,
  todayIso,
  idPrefix,
  errors,
  disabled = false,
}: CertificateEntryFieldsProps): React.ReactElement {
  const inputClass = (hasError: boolean) =>
    `min-h-11 w-full rounded-lg border bg-background px-3 py-2 text-base text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60 sm:text-sm ${
      hasError ? "border-destructive" : "border-input"
    }`;

  const registerSanitizedName = (
    fieldKey: keyof CertificateFormEntry,
    sanitizer: (val: string) => string
  ) => {
    const reg = form.register(`entries.${index}.${fieldKey}`);
    return {
      ...reg,
      onChange: (event: React.ChangeEvent<HTMLInputElement>) => {
        const cleaned = sanitizer(event.target.value);
        if (cleaned !== event.target.value) {
          event.target.value = cleaned;
        }
        return reg.onChange(event);
      },
    };
  };

  const fid = (name: string) => `${idPrefix}-${index}-${name}`;

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {/* BAPTISMAL CERTIFICATE FIELDS */}
      {serviceType === "baptismal_cert" && (
        <>
          <div className="space-y-1.5 sm:col-span-2">
            <label
              htmlFor={fid("baptizedFullName")}
              className="block text-xs font-semibold"
            >
              Full Name of Baptized Person <RequiredMark />
            </label>
            <input
              id={fid("baptizedFullName")}
              type="text"
              autoComplete="name"
              required
              disabled={disabled}
              placeholder="e.g., Maria Clara Santos"
              aria-invalid={Boolean(errors?.baptizedFullName) || undefined}
              aria-describedby={
                errors?.baptizedFullName
                  ? fid("baptizedFullName-error")
                  : undefined
              }
              {...registerSanitizedName(
                "baptizedFullName",
                sanitizeFullNameInput
              )}
              className={inputClass(Boolean(errors?.baptizedFullName))}
            />
            {errors?.baptizedFullName && (
              <p
                id={fid("baptizedFullName-error")}
                className="text-xs text-destructive"
              >
                {errors.baptizedFullName.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <label
              htmlFor={fid("approximateBaptismDate")}
              className="block text-xs font-semibold"
            >
              Date or Approximate Month / Year of Baptism <RequiredMark />
            </label>
            <Controller
              control={form.control}
              name={`entries.${index}.approximateBaptismDate`}
              render={({ field }) => (
                <DatePickerField
                  id={fid("approximateBaptismDate")}
                  name={`entries.${index}.approximateBaptismDate`}
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  disabled={disabled}
                  maxDateIso={todayIso}
                  allowApproximateMonthYear
                  placeholder="Select exact date or month / year"
                  ariaInvalid={Boolean(errors?.approximateBaptismDate)}
                  ariaDescribedBy={
                    errors?.approximateBaptismDate
                      ? fid("approximateBaptismDate-error")
                      : undefined
                  }
                />
              )}
            />
            {errors?.approximateBaptismDate && (
              <p
                id={fid("approximateBaptismDate-error")}
                className="text-xs text-destructive"
              >
                {errors.approximateBaptismDate.message}
              </p>
            )}
          </div>
        </>
      )}

      {/* 1ST COMMUNION & CONFIRMATION COMMON SUBJECT + SACRAMENT DATE */}
      {(serviceType === "first_communion_cert" ||
        serviceType === "confirmation_cert") && (
        <>
          <div className="space-y-1.5 sm:col-span-2">
            <label
              htmlFor={fid("subjectFullName")}
              className="block text-xs font-semibold"
            >
              {serviceType === "first_communion_cert"
                ? "Full Name of Communicant"
                : "Full Name of Confirmed Person"}{" "}
              <RequiredMark />
            </label>
            <input
              id={fid("subjectFullName")}
              type="text"
              autoComplete="name"
              required
              disabled={disabled}
              placeholder="e.g., Juan Carlo Dela Cruz"
              aria-invalid={Boolean(errors?.subjectFullName) || undefined}
              aria-describedby={
                errors?.subjectFullName
                  ? fid("subjectFullName-error")
                  : undefined
              }
              {...registerSanitizedName(
                "subjectFullName",
                sanitizeFullNameInput
              )}
              className={inputClass(Boolean(errors?.subjectFullName))}
            />
            {errors?.subjectFullName && (
              <p
                id={fid("subjectFullName-error")}
                className="text-xs text-destructive"
              >
                {errors.subjectFullName.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <label
              htmlFor={fid("sacramentDate")}
              className="block text-xs font-semibold"
            >
              {serviceType === "first_communion_cert"
                ? "Date or Approximate Month / Year of 1st Communion"
                : "Date or Approximate Month / Year of Confirmation (Kumpil)"}{" "}
              <RequiredMark />
            </label>
            <Controller
              control={form.control}
              name={`entries.${index}.sacramentDate`}
              render={({ field }) => (
                <DatePickerField
                  id={fid("sacramentDate")}
                  name={`entries.${index}.sacramentDate`}
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  disabled={disabled}
                  maxDateIso={todayIso}
                  allowApproximateMonthYear
                  placeholder="Select exact date or month / year"
                  ariaInvalid={Boolean(errors?.sacramentDate)}
                  ariaDescribedBy={
                    errors?.sacramentDate
                      ? fid("sacramentDate-error")
                      : undefined
                  }
                />
              )}
            />
            {errors?.sacramentDate && (
              <p
                id={fid("sacramentDate-error")}
                className="text-xs text-destructive"
              >
                {errors.sacramentDate.message}
              </p>
            )}
          </div>
        </>
      )}

      {/* GOOD MORAL FIELDS */}
      {serviceType === "good_moral_cert" && (
        <>
          <div className="space-y-1.5 sm:col-span-2">
            <label
              htmlFor={fid("subjectFullName")}
              className="block text-xs font-semibold"
            >
              Full Name of Parishioner <RequiredMark />
            </label>
            <input
              id={fid("subjectFullName")}
              type="text"
              autoComplete="name"
              required
              disabled={disabled}
              placeholder="e.g., Ana Marie Villanueva"
              aria-invalid={Boolean(errors?.subjectFullName) || undefined}
              aria-describedby={
                errors?.subjectFullName
                  ? fid("subjectFullName-error")
                  : undefined
              }
              {...registerSanitizedName(
                "subjectFullName",
                sanitizeFullNameInput
              )}
              className={inputClass(Boolean(errors?.subjectFullName))}
            />
            {errors?.subjectFullName && (
              <p
                id={fid("subjectFullName-error")}
                className="text-xs text-destructive"
              >
                {errors.subjectFullName.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor={fid("birthDate")}
              className="block text-xs font-semibold"
            >
              Date of Birth <RequiredMark />
            </label>
            <Controller
              control={form.control}
              name={`entries.${index}.birthDate`}
              render={({ field }) => (
                <DatePickerField
                  id={fid("birthDate")}
                  name={`entries.${index}.birthDate`}
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  disabled={disabled}
                  maxDateIso={todayIso}
                  placeholder="Select date of birth"
                  ariaInvalid={Boolean(errors?.birthDate)}
                  ariaDescribedBy={
                    errors?.birthDate ? fid("birthDate-error") : undefined
                  }
                />
              )}
            />
            {errors?.birthDate && (
              <p
                id={fid("birthDate-error")}
                className="text-xs text-destructive"
              >
                {errors.birthDate.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor={fid("yearsInParish")}
              className="block text-xs font-semibold"
            >
              Years in Parish{" "}
              <span className="font-normal text-muted-foreground">
                (Optional)
              </span>
            </label>
            <input
              id={fid("yearsInParish")}
              type="text"
              disabled={disabled}
              placeholder="e.g., 5 years, Since 2018"
              aria-invalid={Boolean(errors?.yearsInParish) || undefined}
              {...form.register(`entries.${index}.yearsInParish`)}
              className={inputClass(Boolean(errors?.yearsInParish))}
            />
            {errors?.yearsInParish && (
              <p className="text-xs text-destructive">
                {errors.yearsInParish.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <label
              htmlFor={fid("parishAddress")}
              className="block text-xs font-semibold"
            >
              Current Parish / Barangay Address <RequiredMark />
            </label>
            <input
              id={fid("parishAddress")}
              type="text"
              autoComplete="street-address"
              required
              disabled={disabled}
              placeholder="e.g., Brgy. 628, Sta. Mesa, Manila"
              aria-invalid={Boolean(errors?.parishAddress) || undefined}
              aria-describedby={
                errors?.parishAddress ? fid("parishAddress-error") : undefined
              }
              {...form.register(`entries.${index}.parishAddress`)}
              className={inputClass(Boolean(errors?.parishAddress))}
            />
            {errors?.parishAddress && (
              <p
                id={fid("parishAddress-error")}
                className="text-xs text-destructive"
              >
                {errors.parishAddress.message}
              </p>
            )}
          </div>
        </>
      )}

      {/* PARISH PERMISSION LETTER FIELDS */}
      {serviceType === "permission_cert" && (
        <>
          <div className="space-y-1.5 sm:col-span-2">
            <label
              htmlFor={fid("subjectFullName")}
              className="block text-xs font-semibold"
            >
              Recipient&apos;s Full Name <RequiredMark />
            </label>
            <input
              id={fid("subjectFullName")}
              type="text"
              autoComplete="name"
              required
              disabled={disabled}
              placeholder="e.g., Gabriel Luis Mendoza"
              aria-invalid={Boolean(errors?.subjectFullName) || undefined}
              aria-describedby={
                errors?.subjectFullName
                  ? fid("subjectFullName-error")
                  : undefined
              }
              {...registerSanitizedName(
                "subjectFullName",
                sanitizeFullNameInput
              )}
              className={inputClass(Boolean(errors?.subjectFullName))}
            />
            {errors?.subjectFullName && (
              <p
                id={fid("subjectFullName-error")}
                className="text-xs text-destructive"
              >
                {errors.subjectFullName.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor={fid("targetSacrament")}
              className="block text-xs font-semibold"
            >
              Sacrament Being Permitted <RequiredMark />
            </label>
            <select
              id={fid("targetSacrament")}
              required
              disabled={disabled}
              {...form.register(`entries.${index}.targetSacrament`)}
              aria-invalid={Boolean(errors?.targetSacrament) || undefined}
              className={inputClass(Boolean(errors?.targetSacrament))}
            >
              {PERMISSION_SACRAMENT_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
            {errors?.targetSacrament && (
              <p className="text-xs text-destructive">
                {errors.targetSacrament.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor={fid("targetDate")}
              className="block text-xs font-semibold"
            >
              Target Sacrament Date <RequiredMark />
            </label>
            <Controller
              control={form.control}
              name={`entries.${index}.targetDate`}
              render={({ field }) => (
                <DatePickerField
                  id={fid("targetDate")}
                  name={`entries.${index}.targetDate`}
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  disabled={disabled}
                  minDateIso={todayIso}
                  placeholder="Select target date"
                  ariaInvalid={Boolean(errors?.targetDate)}
                  ariaDescribedBy={
                    errors?.targetDate ? fid("targetDate-error") : undefined
                  }
                />
              )}
            />
            {errors?.targetDate && (
              <p
                id={fid("targetDate-error")}
                className="text-xs text-destructive"
              >
                {errors.targetDate.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <label
              htmlFor={fid("receivingParish")}
              className="block text-xs font-semibold"
            >
              Receiving / Host Parish Name <RequiredMark />
            </label>
            <input
              id={fid("receivingParish")}
              type="text"
              required
              disabled={disabled}
              placeholder="e.g., Minor Basilica of the Black Nazarene (Quiapo Church)"
              aria-invalid={Boolean(errors?.receivingParish) || undefined}
              aria-describedby={
                errors?.receivingParish
                  ? `${fid("receivingParish-error")} ${fid("receivingParish-hint")}`
                  : fid("receivingParish-hint")
              }
              {...form.register(`entries.${index}.receivingParish`)}
              className={inputClass(Boolean(errors?.receivingParish))}
            />
            <p
              id={fid("receivingParish-hint")}
              className="text-xs text-muted-foreground"
            >
              Name of the parish where the sacrament will be celebrated.
            </p>
            {errors?.receivingParish && (
              <p
                id={fid("receivingParish-error")}
                className="text-xs text-destructive"
              >
                {errors.receivingParish.message}
              </p>
            )}
          </div>
        </>
      )}

      {/* CERTIFICATE OF NO RECORD FIELDS */}
      {serviceType === "no_record_cert" && (
        <>
          <div className="space-y-1.5 sm:col-span-2">
            <label
              htmlFor={fid("subjectFullName")}
              className="block text-xs font-semibold"
            >
              Full Name to Certify <RequiredMark />
            </label>
            <input
              id={fid("subjectFullName")}
              type="text"
              autoComplete="name"
              required
              disabled={disabled}
              placeholder="e.g., Paolo Miguel Bautista"
              aria-invalid={Boolean(errors?.subjectFullName) || undefined}
              aria-describedby={
                errors?.subjectFullName
                  ? fid("subjectFullName-error")
                  : undefined
              }
              {...registerSanitizedName(
                "subjectFullName",
                sanitizeFullNameInput
              )}
              className={inputClass(Boolean(errors?.subjectFullName))}
            />
            {errors?.subjectFullName && (
              <p
                id={fid("subjectFullName-error")}
                className="text-xs text-destructive"
              >
                {errors.subjectFullName.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor={fid("recordScope")}
              className="block text-xs font-semibold"
            >
              Record Certification Scope <RequiredMark />
            </label>
            <select
              id={fid("recordScope")}
              required
              disabled={disabled}
              {...form.register(`entries.${index}.recordScope`)}
              aria-invalid={Boolean(errors?.recordScope) || undefined}
              className={inputClass(Boolean(errors?.recordScope))}
            >
              {NO_RECORD_SCOPE_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
            {errors?.recordScope && (
              <p className="text-xs text-destructive">
                {errors.recordScope.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor={fid("birthDate")}
              className="block text-xs font-semibold"
            >
              Date of Birth <RequiredMark />
            </label>
            <Controller
              control={form.control}
              name={`entries.${index}.birthDate`}
              render={({ field }) => (
                <DatePickerField
                  id={fid("birthDate")}
                  name={`entries.${index}.birthDate`}
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                  disabled={disabled}
                  maxDateIso={todayIso}
                  placeholder="Select date of birth"
                  ariaInvalid={Boolean(errors?.birthDate)}
                  ariaDescribedBy={
                    errors?.birthDate ? fid("birthDate-error") : undefined
                  }
                />
              )}
            />
            {errors?.birthDate && (
              <p
                id={fid("birthDate-error")}
                className="text-xs text-destructive"
              >
                {errors.birthDate.message}
              </p>
            )}
          </div>
        </>
      )}

      {/* PARENTS' NAMES (Shared by Baptismal, 1st Communion, Confirmation, No Record) */}
      {(serviceType === "baptismal_cert" ||
        serviceType === "first_communion_cert" ||
        serviceType === "confirmation_cert" ||
        serviceType === "no_record_cert") && (
        <>
          <div className="space-y-1.5">
            <label
              htmlFor={fid("fatherName")}
              className="block text-xs font-semibold"
            >
              Father&apos;s Full Name <RequiredMark />
            </label>
            <input
              id={fid("fatherName")}
              type="text"
              required
              disabled={disabled}
              placeholder="e.g., Jose Santos"
              aria-invalid={Boolean(errors?.fatherName) || undefined}
              aria-describedby={
                errors?.fatherName ? fid("fatherName-error") : undefined
              }
              {...registerSanitizedName("fatherName", sanitizeFullNameInput)}
              className={inputClass(Boolean(errors?.fatherName))}
            />
            {errors?.fatherName && (
              <p
                id={fid("fatherName-error")}
                className="text-xs text-destructive"
              >
                {errors.fatherName.message}
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor={fid("motherName")}
              className="block text-xs font-semibold"
            >
              Mother&apos;s Full Name (Maiden Name) <RequiredMark />
            </label>
            <input
              id={fid("motherName")}
              type="text"
              required
              disabled={disabled}
              placeholder="e.g., Elena Reyes"
              aria-invalid={Boolean(errors?.motherName) || undefined}
              aria-describedby={
                errors?.motherName ? fid("motherName-error") : undefined
              }
              {...registerSanitizedName("motherName", sanitizeFullNameInput)}
              className={inputClass(Boolean(errors?.motherName))}
            />
            {errors?.motherName && (
              <p
                id={fid("motherName-error")}
                className="text-xs text-destructive"
              >
                {errors.motherName.message}
              </p>
            )}
          </div>
        </>
      )}

      {/* OPTIONAL FIELDS FOR 1ST COMMUNION & CONFIRMATION */}
      {serviceType === "first_communion_cert" && (
        <div className="space-y-1.5 sm:col-span-2">
          <label
            htmlFor={fid("schoolOrProgram")}
            className="block text-xs font-semibold"
          >
            School or Parish Catechism Program{" "}
            <span className="font-normal text-muted-foreground">
              (Optional)
            </span>
          </label>
          <input
            id={fid("schoolOrProgram")}
            type="text"
            disabled={disabled}
            placeholder="e.g., Sta. Mesa Parochial School or Parish Summer Catechism"
            aria-invalid={Boolean(errors?.schoolOrProgram) || undefined}
            {...form.register(`entries.${index}.schoolOrProgram`)}
            className={inputClass(Boolean(errors?.schoolOrProgram))}
          />
          {errors?.schoolOrProgram && (
            <p className="text-xs text-destructive">
              {errors.schoolOrProgram.message}
            </p>
          )}
        </div>
      )}

      {serviceType === "confirmation_cert" && (
        <div className="space-y-1.5 sm:col-span-2">
          <label
            htmlFor={fid("sponsorNames")}
            className="block text-xs font-semibold"
          >
            Sponsor(s) / Ninong &amp; Ninang{" "}
            <span className="font-normal text-muted-foreground">
              (Optional)
            </span>
          </label>
          <input
            id={fid("sponsorNames")}
            type="text"
            disabled={disabled}
            placeholder="e.g., Roberto Cruz, Lorna Diaz"
            aria-invalid={Boolean(errors?.sponsorNames) || undefined}
            {...registerSanitizedName(
              "sponsorNames",
              sanitizeMultiPersonNameInput
            )}
            className={inputClass(Boolean(errors?.sponsorNames))}
          />
          {errors?.sponsorNames && (
            <p className="text-xs text-destructive">
              {errors.sponsorNames.message}
            </p>
          )}
        </div>
      )}

      {/* PURPOSE OF REQUEST DROPDOWN + OTHER SPECIFY (Shared by all 6 certificates) */}
      <div className="space-y-1.5 sm:col-span-2">
        <label
          htmlFor={fid("purpose")}
          className="block text-xs font-semibold"
        >
          Purpose of Request <RequiredMark />
        </label>
        <Controller
          control={form.control}
          name={`entries.${index}.purpose`}
          render={({ field }) => (
            <PurposeSelectField
              id={fid("purpose")}
              value={field.value}
              onChange={field.onChange}
              onBlur={field.onBlur}
              disabled={disabled}
              ariaInvalid={Boolean(errors?.purpose)}
              ariaDescribedBy={
                errors?.purpose ? fid("purpose-error") : undefined
              }
            />
          )}
        />
        {errors?.purpose && (
          <p id={fid("purpose-error")} className="text-xs text-destructive">
            {errors.purpose.message}
          </p>
        )}
      </div>
    </div>
  );
}
