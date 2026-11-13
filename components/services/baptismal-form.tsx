"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Upload, FileText, AlertCircle, Loader2 } from "lucide-react";
import {
  baptismalRequestSchema,
  validateDocumentFile,
  type BaptismalRequestInput,
} from "@/lib/validations/requests";
import { submitBaptismalRequestAction } from "@/lib/actions/requests";

export function BaptismalForm(): React.ReactElement {
  const router = useRouter();
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [fileError, setFileError] = React.useState<string | null>(null);
  const [serverError, setServerError] = React.useState<string | null>(null);

  const form = useForm<BaptismalRequestInput>({
    resolver: zodResolver(baptismalRequestSchema),
    defaultValues: {
      baptizedFullName: "",
      approximateBaptismDate: "",
      fatherName: "",
      motherName: "",
      purpose: "",
    },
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

  const onSubmit = async (values: BaptismalRequestInput) => {
    setServerError(null);
    if (!selectedFile) {
      setFileError("Please attach a valid government ID (JPG, PNG, or PDF).");
      return;
    }

    const formData = new FormData();
    formData.set("baptizedFullName", values.baptizedFullName);
    formData.set("approximateBaptismDate", values.approximateBaptismDate);
    formData.set("fatherName", values.fatherName);
    formData.set("motherName", values.motherName);
    formData.set("purpose", values.purpose);
    formData.set("document", selectedFile);

    try {
      const result = await submitBaptismalRequestAction(formData);
      if (!result.success) {
        setServerError(result.message);
        return;
      }

      router.push("/ticket?submitted=1");
      router.refresh();
    } catch {
      setServerError(
        "Upload failed before reaching the server. Please make sure your ID file is 5 MB or smaller and try again."
      );
    }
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
          <label htmlFor="baptizedFullName" className="block text-xs font-semibold">
            Full Name of Baptized Person
          </label>
          <input
            id="baptizedFullName"
            type="text"
            placeholder="e.g., Maria Clara Santos"
            {...form.register("baptizedFullName")}
            className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          />
          {form.formState.errors.baptizedFullName && (
            <p className="text-xs text-destructive">
              {form.formState.errors.baptizedFullName.message}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="approximateBaptismDate" className="block text-xs font-semibold">
            Approximate Date / Year of Baptism
          </label>
          <input
            id="approximateBaptismDate"
            type="text"
            placeholder="e.g., May 2004 or 2004-05-15"
            {...form.register("approximateBaptismDate")}
            className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          />
          {form.formState.errors.approximateBaptismDate && (
            <p className="text-xs text-destructive">
              {form.formState.errors.approximateBaptismDate.message}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="purpose" className="block text-xs font-semibold">
            Purpose of Request
          </label>
          <input
            id="purpose"
            type="text"
            placeholder="e.g., School enrollment, Marriage, Employment"
            {...form.register("purpose")}
            className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          />
          {form.formState.errors.purpose && (
            <p className="text-xs text-destructive">
              {form.formState.errors.purpose.message}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="fatherName" className="block text-xs font-semibold">
            Father&apos;s Full Name
          </label>
          <input
            id="fatherName"
            type="text"
            placeholder="e.g., Jose Santos"
            {...form.register("fatherName")}
            className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          />
          {form.formState.errors.fatherName && (
            <p className="text-xs text-destructive">
              {form.formState.errors.fatherName.message}
            </p>
          )}
        </div>

        <div className="space-y-1.5">
          <label htmlFor="motherName" className="block text-xs font-semibold">
            Mother&apos;s Full Name (Maiden Name)
          </label>
          <input
            id="motherName"
            type="text"
            placeholder="e.g., Elena Reyes"
            {...form.register("motherName")}
            className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
          />
          {form.formState.errors.motherName && (
            <p className="text-xs text-destructive">
              {form.formState.errors.motherName.message}
            </p>
          )}
        </div>
      </div>

      {/* Document Upload */}
      <div className="space-y-2">
        <label htmlFor="document-upload" className="block text-xs font-semibold">
          Valid Government ID of Requester (JPG, PNG, or PDF · Max 5 MB)
        </label>
        <div className="rounded-lg border border-dashed border-input bg-muted/40 p-4">
          <input
            id="document-upload"
            type="file"
            accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
            onChange={handleFileChange}
            className="block w-full text-xs text-muted-foreground file:mr-3 file:rounded-md file:border-0 file:bg-primary file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-primary-foreground hover:file:opacity-90"
          />
          {selectedFile ? (
            <div className="mt-2.5 flex items-center gap-2 text-xs text-success">
              <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Selected: <strong>{selectedFile.name}</strong> (
                {(selectedFile.size / 1024).toFixed(0)} KB)
              </span>
            </div>
          ) : (
            <p className="mt-2 flex items-center gap-1.5 text-xs text-muted-foreground">
              <Upload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Uploaded files are stored in a private bucket visible only to you and parish staff.</span>
            </p>
          )}
        </div>
        {fileError && <p className="text-xs text-destructive">{fileError}</p>}
      </div>

      <button
        type="submit"
        disabled={form.formState.isSubmitting}
        className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-xs transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-60"
      >
        {form.formState.isSubmitting && (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        )}
        <span>
          {form.formState.isSubmitting
            ? "Submitting Request..."
            : "Submit Baptismal Certificate Request"}
        </span>
      </button>
    </form>
  );
}

