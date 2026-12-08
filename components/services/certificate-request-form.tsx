"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useFieldArray, useForm } from "react-hook-form";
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

function hasTypedEntryContent(entry: CertificateFormEntry | undefined): boolean {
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
      entry.purpose.trim()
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
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [fileError, setFileError] = React.useState<string | null>(null);
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [isRedirecting, setIsRedirecting] = React.useState(false);
  const [confirmRemoveIdx, setConfirmRemoveIdx] = React.useState<number | null>(
    null
  );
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

  const onSubmit = async (values: CertificateBatchFormValues) => {
    setServerError(null);
    if (!selectedFile) {
      setFileError("Please attach a valid government ID (JPG, PNG, or PDF).");
      return;
    }

    const formData = new FormData();
    formData.set("entriesJson", JSON.stringify(values.entries));
    formData.set("document", selectedFile);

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
          return (
            <section
              key={field.id}
              aria-label={`Certificate Entry ${index + 1}`}
              className="space-y-4 rounded-lg border border-border bg-card p-5 sm:p-6"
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
                        if (hasTypedEntryContent(watchedEntries[index])) {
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

              <CertificateEntryFields
                form={form}
                index={index}
                serviceType={serviceType}
                todayIso={todayIso}
                idPrefix="cert-entry"
                errors={entryErrors}
              />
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
            Add up to {MAX_CERTIFICATE_ITEMS} certificate entries under this
            single request &amp; QR pass (1 requester ID required).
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

      {/* Document Upload */}
      <div className="space-y-2 rounded-lg border border-border bg-card p-5 sm:p-6">
        <label htmlFor="document-upload" className="block text-xs font-semibold">
          Valid Government ID of Requester (JPG, PNG, or PDF · Max 5 MB){" "}
          <span className="text-destructive" aria-hidden="true">
            *
          </span>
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
          <p
            id="document-upload-error"
            role="alert"
            className="text-xs text-destructive"
          >
            {fileError}
          </p>
        )}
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
          {isRedirecting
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
