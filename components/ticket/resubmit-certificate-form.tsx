"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useFieldArray, useForm } from "react-hook-form";
import {
  AlertCircle,
  FileText,
  Loader2,
  Plus,
  Send,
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
  resubmitReturnedCertificateAction,
  type CertificateServiceType,
} from "@/lib/actions/requests";
import { getParishServiceByType } from "@/lib/constants/parish";
import { formatRequestStatus } from "@/lib/utils/requests-display";
import {
  createDefaultCertificateEntry,
  extractCertificateEntriesFromPayload,
  MAX_CERTIFICATE_ITEMS,
  validateDocumentFile,
  type CertificateFormEntry,
} from "@/lib/validations/requests";
import type { Json } from "@/types/database";

export interface ExistingCertificateDocItem {
  id: string;
  fileName: string;
  reviewStatus: string;
}

interface ResubmitCertificateFormProps {
  requestId: string;
  serviceType: CertificateServiceType;
  initialPayload: Json;
  todayIso: string;
  existingDocuments: ExistingCertificateDocItem[];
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

export function ResubmitCertificateForm({
  requestId,
  serviceType,
  initialPayload,
  todayIso,
  existingDocuments,
}: ResubmitCertificateFormProps): React.ReactElement {
  const router = useRouter();
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [fileError, setFileError] = React.useState<string | null>(null);
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [confirmRemoveIdx, setConfirmRemoveIdx] = React.useState<number | null>(
    null
  );
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const formUid = React.useId();

  const serviceMeta = getParishServiceByType(serviceType);
  const initialEntries = React.useMemo(
    () => extractCertificateEntriesFromPayload(initialPayload),
    [initialPayload]
  );

  const resolver = React.useMemo(
    () => createCertificateBatchResolver(serviceType),
    [serviceType]
  );

  const form = useForm<CertificateBatchFormValues>({
    resolver,
    defaultValues: {
      entries: initialEntries,
    },
  });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "entries",
  });

  const watchedEntries = form.watch("entries");
  const hasRejectedDoc = existingDocuments.some(
    (doc) => doc.reviewStatus === "rejected"
  );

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

    if (selectedFile) {
      const err = validateDocumentFile(selectedFile);
      if (err) {
        setFileError(err);
        return;
      }
    }

    const formData = new FormData();
    formData.set("requestId", requestId);
    formData.set("entriesJson", JSON.stringify(values.entries));
    if (selectedFile) {
      formData.set("document", selectedFile);
    }

    try {
      const result = await resubmitReturnedCertificateAction(formData);
      if (!result.success) {
        setServerError(result.message);
        return;
      }

      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      router.refresh();
    } catch {
      setServerError(
        "Could not resubmit your certificate corrections right now. Please try again."
      );
    }
  };

  const isBusy = form.formState.isSubmitting;
  const rootEntriesError =
    form.formState.errors.entries && "message" in form.formState.errors.entries
      ? form.formState.errors.entries.message
      : undefined;

  return (
    <form
      onSubmit={form.handleSubmit(onSubmit)}
      noValidate
      className="space-y-4 rounded-lg border border-warning/40 bg-warning/10 p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-sm font-bold text-foreground">
            Edit &amp; Resubmit Returned {serviceMeta.shortLabel}
          </p>
          <p className="text-xs text-muted-foreground">
            Review the staff remarks above, update your form details below, and
            optionally upload a clearer replacement ID before resubmitting.
          </p>
        </div>
        <span className="text-xs text-muted-foreground">
          <span className="text-destructive">*</span> Required fields
        </span>
      </div>

      {serverError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{serverError}</span>
        </div>
      )}

      {rootEntriesError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{rootEntriesError}</span>
        </div>
      )}

      <div className="space-y-4">
        {fields.map((field, index) => {
          const entryErrors = form.formState.errors.entries?.[index];
          return (
            <div
              key={field.id}
              className="space-y-3 rounded-lg border border-border bg-card p-4 shadow-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2">
                <span className="text-xs font-bold text-foreground">
                  {fields.length > 1
                    ? `${serviceMeta.shortLabel} #${index + 1}`
                    : `${serviceMeta.shortLabel} Details`}
                </span>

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
                      className="inline-flex min-h-8 items-center gap-1 rounded-md border border-border bg-background px-2.5 py-1 text-xs font-semibold text-destructive transition-colors hover:bg-destructive/10 focus-visible:outline-2 focus-visible:outline-ring"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                      <span>Remove</span>
                    </button>
                  ))}
              </div>

              <CertificateEntryFields
                form={form}
                index={index}
                serviceType={serviceType}
                todayIso={todayIso}
                idPrefix={`${formUid}-cert`}
                errors={entryErrors}
                disabled={isBusy}
              />
            </div>
          );
        })}
      </div>

      {/* Optional Replacement ID Section */}
      <div className="space-y-2.5 rounded-lg border border-border bg-card p-4">
        <div className="space-y-1">
          <label
            htmlFor={`${formUid}-replacement-doc`}
            className="block text-xs font-semibold text-foreground"
          >
            Replacement Government ID{" "}
            <span className="font-normal text-muted-foreground">
              (Optional — JPG, PNG, or PDF · Max 5 MB)
            </span>
          </label>
          {hasRejectedDoc && (
            <p className="text-xs font-medium text-warning">
              Staff marked your previous ID upload as Rejected. Please attach a
              clearer replacement ID below if requested.
            </p>
          )}
        </div>

        {existingDocuments.length > 0 && (
          <ul className="space-y-1 text-xs text-muted-foreground">
            {existingDocuments.map((doc) => (
              <li key={doc.id} className="flex flex-wrap items-center gap-2">
                <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate font-medium text-foreground">
                  {doc.fileName}
                </span>
                <span className="rounded bg-muted px-1.5 py-0.5 text-xs">
                  {formatRequestStatus(doc.reviewStatus)}
                </span>
              </li>
            ))}
          </ul>
        )}

        <input
          ref={fileInputRef}
          id={`${formUid}-replacement-doc`}
          type="file"
          accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
          disabled={isBusy}
          aria-invalid={Boolean(fileError) || undefined}
          onChange={handleFileChange}
          className="block w-full text-xs text-muted-foreground file:mr-3 file:rounded-md file:border-0 file:bg-primary file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-primary-foreground hover:file:opacity-90"
        />

        {selectedFile ? (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-success">
            <span className="inline-flex items-center gap-1.5">
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              New file ready: <strong>{selectedFile.name}</strong> (
              {(selectedFile.size / 1024).toFixed(0)} KB)
            </span>
            <button
              type="button"
              onClick={() => {
                setSelectedFile(null);
                setFileError(null);
                if (fileInputRef.current) fileInputRef.current.value = "";
              }}
              className="inline-flex min-h-8 items-center gap-1 rounded-md border border-border bg-background px-2 py-1 text-xs font-medium text-muted-foreground hover:text-destructive focus-visible:outline-2 focus-visible:outline-ring"
            >
              <X className="h-3 w-3" aria-hidden="true" />
              <span>Clear File</span>
            </button>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            Leave blank to keep your existing uploaded ID on file.
          </p>
        )}

        {fileError && (
          <p role="alert" className="text-xs text-destructive">
            {fileError}
          </p>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <button
          type="button"
          onClick={() => {
            if (fields.length >= MAX_CERTIFICATE_ITEMS) return;
            append(createDefaultCertificateEntry());
          }}
          disabled={fields.length >= MAX_CERTIFICATE_ITEMS || isBusy}
          className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-ring"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>
            Add Another Certificate ({fields.length}/{MAX_CERTIFICATE_ITEMS})
          </span>
        </button>

        <button
          type="submit"
          disabled={isBusy}
          className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground shadow-xs transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60"
        >
          {isBusy ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          <span>
            {isBusy ? "Resubmitting..." : "Save Corrections & Resubmit"}
          </span>
        </button>
      </div>
    </form>
  );
}
