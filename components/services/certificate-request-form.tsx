"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Controller, useFieldArray, useForm } from "react-hook-form";
import {
  AlertCircle,
  ArrowLeft,
  FileText,
  Loader2,
  Plus,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { IdTypeSelectField } from "@/components/id-type-select-field";
import {
  CertificateEntryFields,
  createCertificateBatchResolver,
  type CertificateBatchFormValues,
} from "@/components/services/certificate-entry-fields";
import {
  submitCertificateRequestAction,
  type CertificateServiceType,
} from "@/lib/actions/requests";
import { getParishServiceByType } from "@/lib/constants/parish";
import {
  uploadCertificateFilesToStorage,
  type PendingCertificateFileUpload,
} from "@/lib/supabase/client-document-upload";
import {
  createDefaultCertificateEntry,
  MAX_CERTIFICATE_ITEMS,
  validateDocumentFile,
  type CertificateFormEntry,
} from "@/lib/validations/requests";

function getTodayManilaIsoClient(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function hasTypedEntryContent(
  entry: CertificateFormEntry | undefined,
  hasFile: boolean
): boolean {
  if (hasFile) return true;
  if (!entry) return false;
  return Boolean(
    entry.baptizedFullName.trim() ||
      entry.approximateBaptismDate.trim() ||
      entry.subjectFullName.trim() ||
      entry.sacramentDate.trim() ||
      entry.schoolOrProgram.trim() ||
      entry.sponsorNames.trim() ||
      entry.birthDate.trim() ||
      entry.parishAddress.trim() ||
      entry.yearsInParish.trim() ||
      entry.receivingParish.trim() ||
      entry.targetDate.trim() ||
      entry.fatherName.trim() ||
      entry.motherName.trim() ||
      entry.purpose.trim() ||
      entry.idType.trim()
  );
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
  const [filesByFieldId, setFilesByFieldId] = React.useState<
    Record<string, File | null>
  >({});
  const [fileErrorsByFieldId, setFileErrorsByFieldId] = React.useState<
    Record<string, string | null>
  >({});
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [isUploadingFiles, setIsUploadingFiles] = React.useState(false);
  const [isRedirecting, setIsRedirecting] = React.useState(false);
  const [confirmRemoveIdx, setConfirmRemoveIdx] = React.useState<number | null>(
    null
  );
  const redirectTimerRef = React.useRef<number | null>(null);
  const fileInputRefs = React.useRef<Record<string, HTMLInputElement | null>>(
    {}
  );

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
    () => createCertificateBatchResolver(serviceType),
    [serviceType]
  );

  const form = useForm<CertificateBatchFormValues>({
    resolver,
    defaultValues: {
      entries: [createDefaultCertificateEntry()],
    },
  });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "entries",
  });

  const watchedEntries = form.watch("entries");

  const handleAddCertificate = () => {
    if (fields.length >= MAX_CERTIFICATE_ITEMS) return;
    append(createDefaultCertificateEntry());
  };

  const handleRemoveCertificate = (index: number, fieldId: string) => {
    remove(index);
    setConfirmRemoveIdx(null);
    setFilesByFieldId((prev) => {
      const next = { ...prev };
      delete next[fieldId];
      return next;
    });
    setFileErrorsByFieldId((prev) => {
      const next = { ...prev };
      delete next[fieldId];
      return next;
    });
    delete fileInputRefs.current[fieldId];
  };

  const handleFileChange = (
    fieldId: string,
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0] ?? null;
    if (!file) {
      setFilesByFieldId((prev) => ({ ...prev, [fieldId]: null }));
      setFileErrorsByFieldId((prev) => ({ ...prev, [fieldId]: null }));
      return;
    }

    const err = validateDocumentFile(file);
    if (err) {
      setFilesByFieldId((prev) => ({ ...prev, [fieldId]: null }));
      setFileErrorsByFieldId((prev) => ({ ...prev, [fieldId]: err }));
      return;
    }

    setFilesByFieldId((prev) => ({ ...prev, [fieldId]: file }));
    setFileErrorsByFieldId((prev) => ({ ...prev, [fieldId]: null }));
  };

  const clearEntryFile = (fieldId: string) => {
    setFilesByFieldId((prev) => ({ ...prev, [fieldId]: null }));
    setFileErrorsByFieldId((prev) => ({ ...prev, [fieldId]: null }));
    const input = fileInputRefs.current[fieldId];
    if (input) input.value = "";
  };

  const onSubmit = async (values: CertificateBatchFormValues) => {
    setServerError(null);

    const nextFileErrors: Record<string, string | null> = {};
    const uploadsToRun: PendingCertificateFileUpload[] = [];
    let hasValidationError = false;

    fields.forEach((field, index) => {
      const entry = values.entries[index];
      const file = filesByFieldId[field.id] ?? null;
      const trimmedIdType = (entry?.idType ?? "").trim();

      if (index === 0 && !file) {
        nextFileErrors[field.id] =
          "Please attach a valid government ID for Certificate #1 (JPG, PNG, or PDF).";
        hasValidationError = true;
      }

      if (index === 0 || Boolean(file)) {
        if (trimmedIdType.length < 2) {
          form.setError(`entries.${index}.idType`, {
            type: "manual",
            message:
              index === 0
                ? "Please select or specify the valid ID type."
                : `Please select or specify the ID type for Certificate #${index + 1}.`,
          });
          hasValidationError = true;
        }
      }

      if (file) {
        const fileErr = validateDocumentFile(file);
        if (fileErr) {
          nextFileErrors[field.id] = fileErr;
          hasValidationError = true;
        } else if (trimmedIdType.length >= 2) {
          uploadsToRun.push({
            entryIndex: index,
            idType: trimmedIdType,
            file,
          });
        }
      }
    });

    if (hasValidationError) {
      setFileErrorsByFieldId((prev) => ({ ...prev, ...nextFileErrors }));
      return;
    }

    try {
      setIsUploadingFiles(true);
      const uploadResult = await uploadCertificateFilesToStorage(uploadsToRun);
      setIsUploadingFiles(false);

      if (!uploadResult.ok) {
        setServerError(uploadResult.message);
        return;
      }

      const formData = new FormData();
      formData.set("entriesJson", JSON.stringify(values.entries));
      formData.set(
        "uploadedDocumentsJson",
        JSON.stringify(uploadResult.documents)
      );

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
      setIsUploadingFiles(false);
      setIsRedirecting(false);
      setServerError(
        "Upload failed before reaching the server. Please make sure each ID file is 5 MB or smaller and try again."
      );
    }
  };

  const isBusy =
    form.formState.isSubmitting || isUploadingFiles || isRedirecting;
  const attachedCount = fields.filter((f) => Boolean(filesByFieldId[f.id])).length;
  const rootEntriesError =
    form.formState.errors.entries && "message" in form.formState.errors.entries
      ? form.formState.errors.entries.message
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
          {" · "}Fees settled at the counter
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

      {rootEntriesError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-destructive/40 bg-destructive/10 p-3.5 text-xs text-foreground"
        >
          <AlertCircle
            className="mt-0.5 h-4 w-4 shrink-0 text-destructive"
            aria-hidden="true"
          />
          <span>{rootEntriesError}</span>
        </div>
      )}

      <div className="space-y-4">
        {fields.map((field, index) => {
          const entryErrors = form.formState.errors.entries?.[index];
          const selectedFile = filesByFieldId[field.id] ?? null;
          const fileError = fileErrorsByFieldId[field.id] ?? null;
          const isFirst = index === 0;
          const idRequired = isFirst || Boolean(selectedFile);

          return (
            <section
              key={field.id}
              aria-label={`Certificate Entry ${index + 1}`}
              className="space-y-5 rounded-lg border border-border bg-card p-5 sm:p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                <div className="flex items-center gap-2">
                  <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-md bg-brand px-2 font-mono text-xs font-bold text-brand-foreground">
                    {index + 1}
                  </span>
                  <h2 className="font-display text-base font-bold text-foreground">
                    {fields.length > 1
                      ? `${buttonLabel} #${index + 1}`
                      : `${buttonLabel} Details`}
                  </h2>
                </div>

                {fields.length > 1 &&
                  (confirmRemoveIdx === index ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleRemoveCertificate(index, field.id)}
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
                        if (
                          hasTypedEntryContent(
                            watchedEntries[index],
                            Boolean(selectedFile)
                          )
                        ) {
                          setConfirmRemoveIdx(index);
                        } else {
                          handleRemoveCertificate(index, field.id);
                        }
                      }}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-md border border-border bg-background px-2.5 py-1 text-xs font-semibold text-destructive transition-colors hover:bg-destructive/10 focus-visible:outline-2 focus-visible:outline-ring"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Remove</span>
                    </button>
                  ))}
              </div>

              <CertificateEntryFields
                form={form}
                index={index}
                serviceType={serviceType}
                todayIso={todayIso}
                idPrefix="cert-entry"
                errors={entryErrors}
                disabled={isBusy}
              />

              {/* Per-Entry Valid ID Type Dropdown & File Upload */}
              <div className="space-y-4 border-t border-border pt-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor={`cert-entry-${index}-idType`}
                    className="block text-xs font-semibold"
                  >
                    Valid Government ID Type{" "}
                    {idRequired ? (
                      <span className="text-destructive" aria-hidden="true">
                        *
                      </span>
                    ) : (
                      <span className="font-normal text-muted-foreground">
                        (Required if uploading a separate ID for #{index + 1})
                      </span>
                    )}
                  </label>
                  <Controller
                    control={form.control}
                    name={`entries.${index}.idType`}
                    render={({ field: idField }) => (
                      <IdTypeSelectField
                        id={`cert-entry-${index}-idType`}
                        value={idField.value}
                        onChange={(nextVal) => {
                          idField.onChange(nextVal);
                          form.clearErrors(`entries.${index}.idType`);
                        }}
                        onBlur={idField.onBlur}
                        disabled={isBusy}
                        required={idRequired}
                        ariaInvalid={Boolean(entryErrors?.idType)}
                        ariaDescribedBy={
                          entryErrors?.idType
                            ? `cert-entry-${index}-idType-error`
                            : undefined
                        }
                      />
                    )}
                  />
                  {entryErrors?.idType && (
                    <p
                      id={`cert-entry-${index}-idType-error`}
                      className="text-xs text-destructive"
                    >
                      {entryErrors.idType.message}
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <label
                    htmlFor={`cert-entry-${index}-document`}
                    className="block text-xs font-semibold"
                  >
                    {isFirst
                      ? "Valid Government ID Upload (JPG, PNG, or PDF · Max 5 MB)"
                      : `Supporting Government ID for Certificate #${index + 1}`}{" "}
                    {isFirst ? (
                      <span className="text-destructive" aria-hidden="true">
                        *
                      </span>
                    ) : (
                      <span className="font-normal text-muted-foreground">
                        (Optional — upload a separate ID or leave blank to share
                        ID #1)
                      </span>
                    )}
                  </label>
                  <div className="rounded-lg border border-dashed border-input bg-muted/40 p-4">
                    <input
                      ref={(el) => {
                        fileInputRefs.current[field.id] = el;
                      }}
                      id={`cert-entry-${index}-document`}
                      type="file"
                      disabled={isBusy}
                      accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
                      aria-invalid={Boolean(fileError) || undefined}
                      aria-describedby={
                        fileError ? `cert-entry-${index}-doc-error` : undefined
                      }
                      onChange={(e) => handleFileChange(field.id, e)}
                      className="block w-full text-xs text-muted-foreground file:mr-3 file:rounded-md file:border-0 file:bg-primary file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-primary-foreground hover:file:opacity-90 disabled:opacity-60"
                    />
                    {selectedFile ? (
                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-success">
                        <div className="flex items-center gap-2">
                          <FileText
                            className="h-4 w-4 shrink-0"
                            aria-hidden="true"
                          />
                          <span>
                            Selected: <strong>{selectedFile.name}</strong> (
                            {(selectedFile.size / 1024).toFixed(0)} KB)
                          </span>
                        </div>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => clearEntryFile(field.id)}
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
                          Uploaded files are stored in a private bucket visible
                          only to you and parish staff.
                        </span>
                      </p>
                    )}
                  </div>
                  {fileError && (
                    <p
                      id={`cert-entry-${index}-doc-error`}
                      role="alert"
                      className="text-xs text-destructive"
                    >
                      {fileError}
                    </p>
                  )}
                </div>
              </div>
            </section>
          );
        })}
      </div>

      {/* Add Another Certificate */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed border-border bg-muted/25 p-4">
        <div className="space-y-0.5 text-xs">
          <p className="font-semibold text-foreground">
            Requesting certificates for multiple people or family members?
          </p>
          <p className="text-muted-foreground">
            Add up to {MAX_CERTIFICATE_ITEMS} certificate entries under one
            request &amp; QR pass. Attach up to 1 supporting ID per entry (
            {attachedCount} / {fields.length} uploaded).
          </p>
        </div>

        <button
          type="button"
          onClick={handleAddCertificate}
          disabled={fields.length >= MAX_CERTIFICATE_ITEMS || isBusy}
          className="pk-press inline-flex min-h-10 items-center gap-1.5 rounded-md border border-border bg-card px-3.5 py-2 text-xs font-semibold text-foreground hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
          <span>
            Add Another Certificate ({fields.length}/{MAX_CERTIFICATE_ITEMS})
          </span>
        </button>
      </div>

      <button
        type="submit"
        disabled={isBusy}
        className="pk-press inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60"
      >
        {isBusy && (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        )}
        <span>
          {isUploadingFiles
            ? `Uploading Document${uploadsCountLabel(attachedCount)}...`
            : isRedirecting
            ? "Redirecting to My Ticket..."
            : form.formState.isSubmitting
            ? "Submitting Request..."
            : fields.length > 1
            ? `Submit ${buttonLabel} (${fields.length} Entries)`
            : `Submit ${buttonLabel} Request`}
        </span>
      </button>
    </form>
  );
}

function uploadsCountLabel(count: number): string {
  return count === 1 ? "" : "s";
}
