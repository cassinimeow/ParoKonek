import { createClient } from "@/lib/supabase/client";
import {
  validateDocumentFile,
  type UploadedCertificateDocumentInput,
} from "@/lib/validations/requests";

export interface PendingCertificateFileUpload {
  entryIndex: number;
  idType: string;
  file: File;
}

function sanitizeStorageFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 80);
}

/**
 * Uploads 1..N supporting ID documents directly from the browser to the private
 * `request-documents` bucket under `<user_id>/uploads/...` so large multi-file
 * requests never exceed Next.js Server Action / Vercel request body limits.
 */
export async function uploadCertificateFilesToStorage(
  items: PendingCertificateFileUpload[]
): Promise<
  | { ok: true; documents: UploadedCertificateDocumentInput[] }
  | { ok: false; message: string }
> {
  if (items.length === 0) {
    return { ok: true, documents: [] };
  }

  for (const item of items) {
    const fileErr = validateDocumentFile(item.file);
    if (fileErr) {
      return {
        ok: false,
        message: `Certificate #${item.entryIndex + 1}: ${fileErr}`,
      };
    }
    if (item.idType.trim().length < 2) {
      return {
        ok: false,
        message: `Certificate #${item.entryIndex + 1}: Please select or specify the valid ID type.`,
      };
    }
  }

  const supabase = createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, message: "Please sign in to upload documents." };
  }

  const batchId =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;

  const uploadedDocs: UploadedCertificateDocumentInput[] = [];

  for (const item of items) {
    const safeName = sanitizeStorageFileName(item.file.name || "valid-id");
    const storagePath = `${user.id}/uploads/${batchId}/${item.entryIndex}-${Date.now()}-${safeName}`;

    const { error } = await supabase.storage
      .from("request-documents")
      .upload(storagePath, item.file, {
        contentType: item.file.type,
        upsert: false,
      });

    if (error) {
      return {
        ok: false,
        message: `Certificate #${item.entryIndex + 1} document upload failed: ${error.message}`,
      };
    }

    uploadedDocs.push({
      entryIndex: item.entryIndex,
      idType: item.idType.trim(),
      storagePath,
      fileName: item.file.name,
      mimeType: item.file.type as UploadedCertificateDocumentInput["mimeType"],
      sizeBytes: item.file.size,
    });
  }

  return { ok: true, documents: uploadedDocs };
}
