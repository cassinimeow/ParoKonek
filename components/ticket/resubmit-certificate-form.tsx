"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Controller, useFieldArray, useForm } from "react-hook-form";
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
import { IdTypeSelectField } from "@/components/id-type-select-field";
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
import {
  uploadCertificateFilesToStorage,
  type PendingCertificateFileUpload,
} from "@/lib/supabase/client-document-upload";
import { formatRequestStatus } from "@/lib/utils/requests-display";
import {
  createDefaultCertificateEntry,
  extractCertificateEntriesFromPayload,
  MAX_CERTIFICATE_ITEMS,
  validateDocumentFile,
  type CertificateFormEntry,
  type UploadedCertificateDocumentInput,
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

export function ResubmitCertificateForm({
  requestId,
  serviceType,
  initialPayload,
  todayIso,
  existingDocuments,
}: ResubmitCertificateFormProps): React.ReactElement {
  const router = useRouter();
  const [filesByFieldId, setFilesByFieldId] = React.useState<
    Record<string, File | null>
  >({});
  const [fileErrorsByFieldId, setFileErrorsByFieldId] = React.useState<
    Record<string, string | null>
  >({});
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [isUploadingFiles, setIsUploadingFiles] = React.useState(false);
  const [confirmRemoveIdx, setConfirmRemoveIdx] = React.useState<number | null>(
    null
  );
  const fileInputRefs = React.useRef<Record<string, HTMLInputElement | null>>(
    {}
  );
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

  const handleRemoveEntry = (index: number, fieldId: string) => {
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

      if (file) {
        if (trimmedIdType.length < 2) {
          form.setError(`entries.${index}.idType`, {
            type: "manual",
            message:
              fields.length > 1
                ? `Please select or specify the ID type for Certificate #${index + 1}.`
                : "Please select or specify the valid ID type.",
          });
          hasValidationError = true;
        }

        const err = validateDocumentFile(file);
        if (err) {
          nextFileErrors[field.id] = err;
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
      let uploadedDocsPayload: UploadedCertificateDocumentInput[] = [];

      if (uploadsToRun.length > 0) {
        setIsUploadingFiles(true);
        const uploadResult = await uploadCertificateFilesToStorage(uploadsToRun);
        setIsUploadingFiles(false);

        if (!uploadResult.ok) {
          setServerError(uploadResult.message);
          return;
        }
        uploadedDocsPayload = uploadResult.documents;
      }

      const formData = new FormData();
      formData.set("requestId", requestId);
      formData.set("entriesJson", JSON.stringify(values.entries));
      if (uploadedDocsPayload.length > 0) {
        formData.set(
          "uploadedDocumentsJson",
          JSON.stringify(uploadedDocsPayload)
        );
      }

      const result = await resubmitReturnedCertificateAction(formData);
      if (!result.success) {
        setServerError(result.message);
        return;
      }

      setFilesByFieldId({});
      setFileErrorsByFieldId({});
      Object.values(fileInputRefs.current).forEach((el) => {
        if (el) el.value = "";
      });
      router.refresh();
    } catch {
      setIsUploadingFiles(false);
      setServerError(
        "Could not resubmit your certificate corrections right now. Please try again."
      );
    }
  };

  const isBusy = form.formState.isSubmitting || isUploadingFiles;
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
            optionally upload a clearer replacement or additional ID for any
            entry before resubmitting.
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
          const selectedFile = filesByFieldId[field.id] ?? null;
          const fileError = fileErrorsByFieldId[field.id] ?? null;
          const idRequired = Boolean(selectedFile);

          return (
            <div
              key={field.id}
              className="space-y-4 rounded-lg border border-border bg-card p-4 shadow-xs"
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
                        onClick={() => handleRemoveEntry(index, field.id)}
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
                          handleRemoveEntry(index, field.id);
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

              {/* Per-Entry Valid ID Type + Optional Replacement/Additional File */}
              <div className="space-y-3 border-t border-border pt-3">
                <div className="space-y-1.5">
                  <label
                    htmlFor={`${formUid}-cert-${index}-idType`}
                    className="block text-xs font-semibold text-foreground"
                  >
                    Valid Government ID Type{" "}
                    {idRequired ? (
                      <span className="text-destructive" aria-hidden="true">
                        *
                      </span>
                    ) : (
                      <span className="font-normal text-muted-foreground">
                        (Required when uploading a replacement ID)
                      </span>
                    )}
                  </label>
                  <Controller
                    control={form.control}
                    name={`entries.${index}.idType`}
                    render={({ field: idField }) => (
                      <IdTypeSelectField
                        id={`${formUid}-cert-${index}-idType`}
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
                            ? `${formUid}-cert-${index}-idType-error`
                            : undefined
                        }
                      />
                    )}
                  />
                  {entryErrors?.idType && (
                    <p
                      id={`${formUid}-cert-${index}-idType-error`}
                      className="text-xs text-destructive"
                    >
                      {entryErrors.idType.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor={`${formUid}-cert-${index}-replacement-doc`}
                    className="block text-xs font-semibold text-foreground"
                  >
                    {fields.length > 1
                      ? `Replacement / Additional ID for Certificate #${index + 1}`
                      : "Replacement Government ID"}{" "}
                    <span className="font-normal text-muted-foreground">
                      (Optional — JPG, PNG, or PDF · Max 5 MB)
                    </span>
                  </label>
                  <input
                    ref={(el) => {
                      fileInputRefs.current[field.id] = el;
                    }}
                    id={`${formUid}-cert-${index}-replacement-doc`}
                    type="file"
                    accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
                    disabled={isBusy}
                    aria-invalid={Boolean(fileError) || undefined}
                    onChange={(e) => handleFileChange(field.id, e)}
                    className="block w-full text-xs text-muted-foreground file:mr-3 file:rounded-md file:border-0 file:bg-primary file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-primary-foreground hover:file:opacity-90 disabled:opacity-60"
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
                        disabled={isBusy}
                        onClick={() => clearEntryFile(field.id)}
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
              </div>
            </div>
          );
        })}
      </div>

      {/* Existing Uploaded Documents Summary */}
      {existingDocuments.length > 0 && (
        <div className="space-y-2 rounded-lg border border-border bg-card p-4">
          <p className="text-xs font-semibold text-foreground">
            Previously Uploaded Documents ({existingDocuments.length})
          </p>
          {hasRejectedDoc && (
            <p className="text-xs font-medium text-warning">
              Staff marked one or more uploaded IDs as Rejected. Please attach a
              clearer replacement ID on the matching entry above.
            </p>
          )}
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
        </div>
      )}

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
            {isUploadingFiles
              ? "Uploading Documents..."
              : form.formState.isSubmitting
              ? "Resubmitting..."
              : "Save Corrections & Resubmit"}
          </span>
        </button>
      </div>
    </form>
  );
}
