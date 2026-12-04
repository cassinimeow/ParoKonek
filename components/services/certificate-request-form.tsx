"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Controller, useForm, type FieldErrors, type Resolver } from "react-hook-form";
import { AlertCircle, ArrowLeft, FileText, Loader2, Upload, X } from "lucide-react";
import { DatePickerField } from "@/components/date-picker-field";
import { PurposeSelectField } from "@/components/purpose-select-field";
import {
  submitCertificateRequestAction,
  type CertificateServiceType,
} from "@/lib/actions/requests";
import { getParishServiceByType } from "@/lib/constants/parish";
import {
  baptismalRequestSchema,
  confirmationRequestSchema,
  firstCommunionRequestSchema,
  goodMoralRequestSchema,
  NO_RECORD_SCOPE_OPTIONS,
  noRecordRequestSchema,
  PERMISSION_SACRAMENT_OPTIONS,
  permissionRequestSchema,
  validateDocumentFile,
} from "@/lib/validations/requests";

interface CertificateFormValues {
  baptizedFullName: string;
  approximateBaptismDate: string;
  subjectFullName: string;
  sacramentDate: string;
  schoolOrProgram: string;
  sponsorNames: string;
  birthDate: string;
  parishAddress: string;
  yearsInParish: string;
  targetSacrament: string;
  receivingParish: string;
  targetDate: string;
  recordScope: string;
  fatherName: string;
  motherName: string;
  purpose: string;
}

const DEFAULT_VALUES: CertificateFormValues = {
  baptizedFullName: "",
  approximateBaptismDate: "",
  subjectFullName: "",
  sacramentDate: "",
  schoolOrProgram: "",
  sponsorNames: "",
  birthDate: "",
  parishAddress: "",
  yearsInParish: "",
  targetSacrament: PERMISSION_SACRAMENT_OPTIONS[0],
  receivingParish: "",
  targetDate: "",
  recordScope: NO_RECORD_SCOPE_OPTIONS[0],
  fatherName: "",
  motherName: "",
  purpose: "",
};

function getTodayManilaIsoClient(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function getSchemaForServiceType(serviceType: CertificateServiceType) {
  switch (serviceType) {
    case "baptismal_cert":
      return baptismalRequestSchema;
    case "first_communion_cert":
      return firstCommunionRequestSchema;
    case "confirmation_cert":
      return confirmationRequestSchema;
    case "good_moral_cert":
      return goodMoralRequestSchema;
    case "permission_cert":
      return permissionRequestSchema;
    case "no_record_cert":
      return noRecordRequestSchema;
  }
}

function createCertificateResolver(
  serviceType: CertificateServiceType
): Resolver<CertificateFormValues> {
  const schema = getSchemaForServiceType(serviceType);
  return async (values) => {
    const parsed = schema.safeParse(values);
    if (parsed.success) {
      return { values, errors: {} };
    }
    const errors: FieldErrors<CertificateFormValues> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path[0];
      if (typeof key === "string" && !(key in errors)) {
        const fieldKey = key as keyof CertificateFormValues;
        errors[fieldKey] = {
          type: issue.code,
          message: issue.message,
        };
      }
    }
    return { values: {}, errors };
  };
}

interface CertificateRequestFormProps {
  serviceType: CertificateServiceType;
  displayName?: string;
}

export function CertificateRequestForm({
  serviceType,
  displayName,
}: CertificateRequestFormProps): React.ReactElement {
  const router = useRouter();
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [fileError, setFileError] = React.useState<string | null>(null);
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [isRedirecting, setIsRedirecting] = React.useState(false);
  const redirectTimerRef = React.useRef<number | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    return () => {
      if (redirectTimerRef.current !== null) {
        window.clearTimeout(redirectTimerRef.current);
      }
    };
  }, []);

  const todayIso = React.useMemo(() => getTodayManilaIsoClient(), []);
  const serviceMeta = getParishServiceByType(serviceType);
  const buttonLabel = displayName ?? serviceMeta.shortLabel;

  const resolver = React.useMemo(
    () => createCertificateResolver(serviceType),
    [serviceType]
  );

  const form = useForm<CertificateFormValues>({
    resolver,
    defaultValues: DEFAULT_VALUES,
  });

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    if (!file) {
      setSelectedFile(null);
      setFileError(null);
      return;
    }

    const err = validateDocumentFile(file);
    if (err) {
      setSelectedFile(null);
      setFileError(err);
      return;
    }

    setFileError(null);
    setSelectedFile(file);
  };

  const onSubmit = async (values: CertificateFormValues) => {
    setServerError(null);
    if (!selectedFile) {
      setFileError("Please attach a valid government ID (JPG, PNG, or PDF).");
      return;
    }

    const formData = new FormData();
    formData.set("purpose", values.purpose);
    formData.set("document", selectedFile);

    switch (serviceType) {
      case "baptismal_cert":
        formData.set("baptizedFullName", values.baptizedFullName);
        formData.set("approximateBaptismDate", values.approximateBaptismDate);
        formData.set("fatherName", values.fatherName);
        formData.set("motherName", values.motherName);
        break;
      case "first_communion_cert":
        formData.set("subjectFullName", values.subjectFullName);
        formData.set("sacramentDate", values.sacramentDate);
        formData.set("schoolOrProgram", values.schoolOrProgram);
        formData.set("fatherName", values.fatherName);
        formData.set("motherName", values.motherName);
        break;
      case "confirmation_cert":
        formData.set("subjectFullName", values.subjectFullName);
        formData.set("sacramentDate", values.sacramentDate);
        formData.set("sponsorNames", values.sponsorNames);
        formData.set("fatherName", values.fatherName);
        formData.set("motherName", values.motherName);
        break;
      case "good_moral_cert":
        formData.set("subjectFullName", values.subjectFullName);
        formData.set("birthDate", values.birthDate);
        formData.set("parishAddress", values.parishAddress);
        formData.set("yearsInParish", values.yearsInParish);
        break;
      case "permission_cert":
        formData.set("subjectFullName", values.subjectFullName);
        formData.set("targetSacrament", values.targetSacrament);
        formData.set("receivingParish", values.receivingParish);
        formData.set("targetDate", values.targetDate);
        break;
      case "no_record_cert":
        formData.set("subjectFullName", values.subjectFullName);
        formData.set("recordScope", values.recordScope);
        formData.set("birthDate", values.birthDate);
        formData.set("fatherName", values.fatherName);
        formData.set("motherName", values.motherName);
        break;
    }

    try {
      const result = await submitCertificateRequestAction(serviceType, formData);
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
        "Upload failed before reaching the server. Please make sure your ID file is 5 MB or smaller and try again."
      );
    }
  };

  const isBusy = form.formState.isSubmitting || isRedirecting;
  const errors = form.formState.errors;

  const inputClass = (hasError: boolean) =>
    `min-h-11 w-full rounded-lg border bg-background px-3 py-2 text-base text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring sm:text-sm ${
      hasError ? "border-destructive" : "border-input"
    }`;

  return (
    <form
      onSubmit={form.handleSubmit(onSubmit)}
      noValidate
      data-submitting={isBusy ? "true" : undefined}
      className="space-y-5 rounded-lg border border-border bg-card p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3 text-xs text-muted-foreground">
        <Link
          href="/services"
          className="inline-flex min-h-9 items-center gap-1.5 font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Back to Services</span>
        </Link>
        <span>
          Fields marked <span className="text-destructive">*</span> are required · Fees settled at the counter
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

      <div className="grid gap-4 sm:grid-cols-2">
        {/* BAPTISMAL CERTIFICATE FIELDS */}
        {serviceType === "baptismal_cert" && (
          <>
            <div className="space-y-1.5 sm:col-span-2">
              <label
                htmlFor="baptizedFullName"
                className="block text-xs font-semibold"
              >
                Full Name of Baptized Person{" "}
                <span className="text-destructive" aria-hidden="true">*</span>
              </label>
              <input
                id="baptizedFullName"
                type="text"
                autoComplete="name"
                required
                placeholder="e.g., Maria Clara Santos"
                aria-invalid={Boolean(errors.baptizedFullName) || undefined}
                aria-describedby={
                  errors.baptizedFullName ? "baptizedFullName-error" : undefined
                }
                {...form.register("baptizedFullName")}
                className={inputClass(Boolean(errors.baptizedFullName))}
              />
              {errors.baptizedFullName && (
                <p id="baptizedFullName-error" className="text-xs text-destructive">
                  {errors.baptizedFullName.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label
                htmlFor="approximateBaptismDate"
                className="block text-xs font-semibold"
              >
                Date or Approximate Month / Year of Baptism{" "}
                <span className="text-destructive" aria-hidden="true">*</span>
              </label>
              <Controller
                control={form.control}
                name="approximateBaptismDate"
                render={({ field }) => (
                  <DatePickerField
                    id="approximateBaptismDate"
                    name="approximateBaptismDate"
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    maxDateIso={todayIso}
                    allowApproximateMonthYear
                    placeholder="Select exact date or month / year"
                    ariaInvalid={Boolean(errors.approximateBaptismDate)}
                    ariaDescribedBy={
                      errors.approximateBaptismDate
                        ? "approximateBaptismDate-error"
                        : undefined
                    }
                  />
                )}
              />
              {errors.approximateBaptismDate && (
                <p
                  id="approximateBaptismDate-error"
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
                htmlFor="subjectFullName"
                className="block text-xs font-semibold"
              >
                {serviceType === "first_communion_cert"
                  ? "Full Name of Communicant"
                  : "Full Name of Confirmed Person"}
              </label>
              <input
                id="subjectFullName"
                type="text"
                autoComplete="name"
                placeholder="e.g., Juan Carlo Dela Cruz"
                aria-invalid={Boolean(errors.subjectFullName) || undefined}
                {...form.register("subjectFullName")}
                className={inputClass(Boolean(errors.subjectFullName))}
              />
              {errors.subjectFullName && (
                <p className="text-xs text-destructive">
                  {errors.subjectFullName.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label
                htmlFor="sacramentDate"
                className="block text-xs font-semibold"
              >
                {serviceType === "first_communion_cert"
                  ? "Date or Approximate Month / Year of 1st Communion"
                  : "Date or Approximate Month / Year of Confirmation (Kumpil)"}
              </label>
              <Controller
                control={form.control}
                name="sacramentDate"
                render={({ field }) => (
                  <DatePickerField
                    id="sacramentDate"
                    name="sacramentDate"
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    maxDateIso={todayIso}
                    allowApproximateMonthYear
                    placeholder="Select exact date or month / year"
                    ariaInvalid={Boolean(errors.sacramentDate)}
                  />
                )}
              />
              {errors.sacramentDate && (
                <p className="text-xs text-destructive">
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
                htmlFor="subjectFullName"
                className="block text-xs font-semibold"
              >
                Full Name of Parishioner
              </label>
              <input
                id="subjectFullName"
                type="text"
                autoComplete="name"
                placeholder="e.g., Ana Marie Villanueva"
                aria-invalid={Boolean(errors.subjectFullName) || undefined}
                {...form.register("subjectFullName")}
                className={inputClass(Boolean(errors.subjectFullName))}
              />
              {errors.subjectFullName && (
                <p className="text-xs text-destructive">
                  {errors.subjectFullName.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="birthDate" className="block text-xs font-semibold">
                Date of Birth
              </label>
              <Controller
                control={form.control}
                name="birthDate"
                render={({ field }) => (
                  <DatePickerField
                    id="birthDate"
                    name="birthDate"
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    maxDateIso={todayIso}
                    placeholder="Select date of birth"
                    ariaInvalid={Boolean(errors.birthDate)}
                  />
                )}
              />
              {errors.birthDate && (
                <p className="text-xs text-destructive">
                  {errors.birthDate.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="yearsInParish"
                className="block text-xs font-semibold"
              >
                Years in Parish{" "}
                <span className="font-normal text-muted-foreground">
                  (Optional)
                </span>
              </label>
              <input
                id="yearsInParish"
                type="text"
                placeholder="e.g., 5 years, Since 2018"
                aria-invalid={Boolean(errors.yearsInParish) || undefined}
                {...form.register("yearsInParish")}
                className={inputClass(Boolean(errors.yearsInParish))}
              />
              {errors.yearsInParish && (
                <p className="text-xs text-destructive">
                  {errors.yearsInParish.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label
                htmlFor="parishAddress"
                className="block text-xs font-semibold"
              >
                Current Parish / Barangay Address
              </label>
              <input
                id="parishAddress"
                type="text"
                autoComplete="street-address"
                placeholder="e.g., Brgy. 628, Sta. Mesa, Manila"
                aria-invalid={Boolean(errors.parishAddress) || undefined}
                {...form.register("parishAddress")}
                className={inputClass(Boolean(errors.parishAddress))}
              />
              {errors.parishAddress && (
                <p className="text-xs text-destructive">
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
                htmlFor="subjectFullName"
                className="block text-xs font-semibold"
              >
                Recipient&apos;s Full Name
              </label>
              <input
                id="subjectFullName"
                type="text"
                autoComplete="name"
                placeholder="e.g., Gabriel Luis Mendoza"
                aria-invalid={Boolean(errors.subjectFullName) || undefined}
                {...form.register("subjectFullName")}
                className={inputClass(Boolean(errors.subjectFullName))}
              />
              {errors.subjectFullName && (
                <p className="text-xs text-destructive">
                  {errors.subjectFullName.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="targetSacrament"
                className="block text-xs font-semibold"
              >
                Sacrament Being Permitted
              </label>
              <select
                id="targetSacrament"
                {...form.register("targetSacrament")}
                aria-invalid={Boolean(errors.targetSacrament) || undefined}
                className={inputClass(Boolean(errors.targetSacrament))}
              >
                {PERMISSION_SACRAMENT_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
              {errors.targetSacrament && (
                <p className="text-xs text-destructive">
                  {errors.targetSacrament.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="targetDate" className="block text-xs font-semibold">
                Target Sacrament Date
              </label>
              <Controller
                control={form.control}
                name="targetDate"
                render={({ field }) => (
                  <DatePickerField
                    id="targetDate"
                    name="targetDate"
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    minDateIso={todayIso}
                    placeholder="Select target date"
                    ariaInvalid={Boolean(errors.targetDate)}
                  />
                )}
              />
              {errors.targetDate && (
                <p className="text-xs text-destructive">
                  {errors.targetDate.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label
                htmlFor="receivingParish"
                className="block text-xs font-semibold"
              >
                Receiving / Host Parish Name{" "}
                <span className="text-destructive" aria-hidden="true">*</span>
              </label>
              <input
                id="receivingParish"
                type="text"
                required
                placeholder="e.g., Minor Basilica of the Black Nazarene (Quiapo Church)"
                aria-invalid={Boolean(errors.receivingParish) || undefined}
                aria-describedby={
                  errors.receivingParish
                    ? "receivingParish-error receivingParish-hint"
                    : "receivingParish-hint"
                }
                {...form.register("receivingParish")}
                className={inputClass(Boolean(errors.receivingParish))}
              />
              <p id="receivingParish-hint" className="text-xs text-muted-foreground">
                Name of the parish where the sacrament will be celebrated.
              </p>
              {errors.receivingParish && (
                <p id="receivingParish-error" className="text-xs text-destructive">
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
                htmlFor="subjectFullName"
                className="block text-xs font-semibold"
              >
                Full Name to Certify
              </label>
              <input
                id="subjectFullName"
                type="text"
                autoComplete="name"
                placeholder="e.g., Paolo Miguel Bautista"
                aria-invalid={Boolean(errors.subjectFullName) || undefined}
                {...form.register("subjectFullName")}
                className={inputClass(Boolean(errors.subjectFullName))}
              />
              {errors.subjectFullName && (
                <p className="text-xs text-destructive">
                  {errors.subjectFullName.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="recordScope"
                className="block text-xs font-semibold"
              >
                Record Certification Scope
              </label>
              <select
                id="recordScope"
                {...form.register("recordScope")}
                aria-invalid={Boolean(errors.recordScope) || undefined}
                className={inputClass(Boolean(errors.recordScope))}
              >
                {NO_RECORD_SCOPE_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
              {errors.recordScope && (
                <p className="text-xs text-destructive">
                  {errors.recordScope.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="birthDate" className="block text-xs font-semibold">
                Date of Birth
              </label>
              <Controller
                control={form.control}
                name="birthDate"
                render={({ field }) => (
                  <DatePickerField
                    id="birthDate"
                    name="birthDate"
                    value={field.value}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    maxDateIso={todayIso}
                    placeholder="Select date of birth"
                    ariaInvalid={Boolean(errors.birthDate)}
                  />
                )}
              />
              {errors.birthDate && (
                <p className="text-xs text-destructive">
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
              <label htmlFor="fatherName" className="block text-xs font-semibold">
                Father&apos;s Full Name{" "}
                <span className="text-destructive" aria-hidden="true">*</span>
              </label>
              <input
                id="fatherName"
                type="text"
                required
                placeholder="e.g., Jose Santos"
                aria-invalid={Boolean(errors.fatherName) || undefined}
                aria-describedby={errors.fatherName ? "fatherName-error" : undefined}
                {...form.register("fatherName")}
                className={inputClass(Boolean(errors.fatherName))}
              />
              {errors.fatherName && (
                <p id="fatherName-error" className="text-xs text-destructive">
                  {errors.fatherName.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="motherName" className="block text-xs font-semibold">
                Mother&apos;s Full Name (Maiden Name){" "}
                <span className="text-destructive" aria-hidden="true">*</span>
              </label>
              <input
                id="motherName"
                type="text"
                required
                placeholder="e.g., Elena Reyes"
                aria-invalid={Boolean(errors.motherName) || undefined}
                aria-describedby={errors.motherName ? "motherName-error" : undefined}
                {...form.register("motherName")}
                className={inputClass(Boolean(errors.motherName))}
              />
              {errors.motherName && (
                <p id="motherName-error" className="text-xs text-destructive">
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
              htmlFor="schoolOrProgram"
              className="block text-xs font-semibold"
            >
              School or Parish Catechism Program{" "}
              <span className="font-normal text-muted-foreground">
                (Optional)
              </span>
            </label>
            <input
              id="schoolOrProgram"
              type="text"
              placeholder="e.g., Sta. Mesa Parochial School or Parish Summer Catechism"
              aria-invalid={Boolean(errors.schoolOrProgram) || undefined}
              {...form.register("schoolOrProgram")}
              className={inputClass(Boolean(errors.schoolOrProgram))}
            />
            {errors.schoolOrProgram && (
              <p className="text-xs text-destructive">
                {errors.schoolOrProgram.message}
              </p>
            )}
          </div>
        )}

        {serviceType === "confirmation_cert" && (
          <div className="space-y-1.5 sm:col-span-2">
            <label
              htmlFor="sponsorNames"
              className="block text-xs font-semibold"
            >
              Sponsor(s) / Ninong &amp; Ninang{" "}
              <span className="font-normal text-muted-foreground">
                (Optional)
              </span>
            </label>
            <input
              id="sponsorNames"
              type="text"
              placeholder="e.g., Roberto Cruz, Lorna Diaz"
              aria-invalid={Boolean(errors.sponsorNames) || undefined}
              {...form.register("sponsorNames")}
              className={inputClass(Boolean(errors.sponsorNames))}
            />
            {errors.sponsorNames && (
              <p className="text-xs text-destructive">
                {errors.sponsorNames.message}
              </p>
            )}
          </div>
        )}

        {/* PURPOSE OF REQUEST DROPDOWN + OTHER SPECIFY (Shared by all 6 certificates) */}
        <div className="space-y-1.5 sm:col-span-2">
          <label htmlFor="purpose" className="block text-xs font-semibold">
            Purpose of Request{" "}
            <span className="text-destructive" aria-hidden="true">*</span>
          </label>
          <Controller
            control={form.control}
            name="purpose"
            render={({ field }) => (
              <PurposeSelectField
                id="purpose"
                value={field.value}
                onChange={field.onChange}
                onBlur={field.onBlur}
                ariaInvalid={Boolean(errors.purpose)}
                ariaDescribedBy={errors.purpose ? "purpose-error" : undefined}
              />
            )}
          />
          {errors.purpose && (
            <p id="purpose-error" className="text-xs text-destructive">
              {errors.purpose.message}
            </p>
          )}
        </div>
      </div>

      {/* Document Upload */}
      <div className="space-y-2">
        <label htmlFor="document-upload" className="block text-xs font-semibold">
          Valid Government ID of Requester (JPG, PNG, or PDF · Max 5 MB){" "}
          <span className="text-destructive" aria-hidden="true">*</span>
        </label>
        <div className="rounded-lg border border-dashed border-input bg-muted/40 p-4">
          <input
            ref={fileInputRef}
            id="document-upload"
            type="file"
            accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
            aria-invalid={Boolean(fileError) || undefined}
            aria-describedby={fileError ? "document-upload-error" : undefined}
            onChange={handleFileChange}
            className="block w-full text-xs text-muted-foreground file:mr-3 file:rounded-md file:border-0 file:bg-primary file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-primary-foreground hover:file:opacity-90"
          />
          {selectedFile ? (
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-success">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  Selected: <strong>{selectedFile.name}</strong> (
                  {(selectedFile.size / 1024).toFixed(0)} KB)
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedFile(null);
                  setFileError(null);
                  if (fileInputRef.current) fileInputRef.current.value = "";
                }}
                className="inline-flex min-h-8 items-center gap-1 rounded-md border border-border bg-card px-2 py-1 text-xs font-medium text-muted-foreground hover:text-destructive focus-visible:outline-2 focus-visible:outline-ring"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Clear File</span>
              </button>
            </div>
          ) : (
            <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                Uploaded files are stored in a private bucket visible only to
                you and parish staff.
              </span>
            </p>
          )}
        </div>
        {fileError && (
          <p id="document-upload-error" role="alert" className="text-xs text-destructive">
            {fileError}
          </p>
        )}
      </div>

      <button
        type="submit"
        disabled={isBusy}
        className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60"
      >
        {isBusy && (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        )}
        <span>
          {isRedirecting
            ? "Redirecting to My Ticket..."
            : form.formState.isSubmitting
            ? "Submitting Request..."
            : `Submit ${buttonLabel} Request`}
        </span>
      </button>
    </form>
  );
}
