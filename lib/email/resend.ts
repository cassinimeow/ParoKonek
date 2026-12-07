import { Resend } from "resend";
import { getSiteBaseUrl } from "@/lib/utils/site-url";
import {
  buildAccountLockedSecurityEmail,
  buildRequestApprovedEmail,
  buildRequestCompletedEmail,
  buildRequestDeclinedEmail,
  buildRequestReturnedEmail,
  buildRequestSubmittedEmail,
  type EmailMessageContent,
} from "@/lib/email/templates";

export { getSiteBaseUrl };

export interface EmailSendResult {
  sent: boolean;
  skipped?: boolean;
  error?: string;
}

const DEFAULT_FROM_ADDRESS =
  "ParoKonek · Nuestra Señora de Salvacion Parish <onboarding@resend.dev>";

function getResendConfig(): { apiKey: string; from: string } | null {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey || apiKey.includes("your-resend-api-key")) {
    return null;
  }
  const from = process.env.RESEND_FROM_EMAIL?.trim() || DEFAULT_FROM_ADDRESS;
  return { apiKey, from };
}

export async function sendTransactionalEmail(params: {
  to: string;
  content: EmailMessageContent;
}): Promise<EmailSendResult> {
  if (!params.to || !params.to.includes("@")) {
    return { sent: false, skipped: true, error: "Invalid recipient email." };
  }

  const config = getResendConfig();
  if (!config) {
    return {
      sent: false,
      skipped: true,
      error: "RESEND_API_KEY is not configured.",
    };
  }

  try {
    const resend = new Resend(config.apiKey);
    const { error } = await resend.emails.send({
      from: config.from,
      to: params.to,
      subject: params.content.subject,
      html: params.content.html,
      text: params.content.text,
    });

    if (error) {
      console.warn("[ParoKonek Email] Resend API returned error:", error);
      return { sent: false, error: error.message };
    }

    return { sent: true };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Unknown email transport error.";
    console.warn("[ParoKonek Email] Failed to send email:", message);
    return { sent: false, error: message };
  }
}

export async function notifyRequestSubmitted(params: {
  to: string;
  fullName: string;
  referenceNo: string;
  serviceLabel: string;
}): Promise<EmailSendResult> {
  return sendTransactionalEmail({
    to: params.to,
    content: buildRequestSubmittedEmail({
      fullName: params.fullName,
      referenceNo: params.referenceNo,
      serviceLabel: params.serviceLabel,
      portalUrl: getSiteBaseUrl(),
    }),
  });
}

export async function notifyRequestApproved(params: {
  to: string;
  fullName: string;
  referenceNo: string;
  serviceLabel: string;
  claimDateLabel: string;
  ticketCode: string;
  validUntilLabel: string;
}): Promise<EmailSendResult> {
  return sendTransactionalEmail({
    to: params.to,
    content: buildRequestApprovedEmail({
      fullName: params.fullName,
      referenceNo: params.referenceNo,
      serviceLabel: params.serviceLabel,
      claimDateLabel: params.claimDateLabel,
      ticketCode: params.ticketCode,
      validUntilLabel: params.validUntilLabel,
      portalUrl: getSiteBaseUrl(),
    }),
  });
}

export async function notifyRequestReturned(params: {
  to: string;
  fullName: string;
  referenceNo: string;
  serviceLabel: string;
  remarks: string;
  requiresDocumentUpload?: boolean;
}): Promise<EmailSendResult> {
  return sendTransactionalEmail({
    to: params.to,
    content: buildRequestReturnedEmail({
      fullName: params.fullName,
      referenceNo: params.referenceNo,
      serviceLabel: params.serviceLabel,
      remarks: params.remarks,
      portalUrl: getSiteBaseUrl(),
      requiresDocumentUpload: params.requiresDocumentUpload,
    }),
  });
}

export async function notifyRequestDeclined(params: {
  to: string;
  fullName: string;
  referenceNo: string;
  serviceLabel: string;
  remarks: string;
}): Promise<EmailSendResult> {
  return sendTransactionalEmail({
    to: params.to,
    content: buildRequestDeclinedEmail({
      fullName: params.fullName,
      referenceNo: params.referenceNo,
      serviceLabel: params.serviceLabel,
      remarks: params.remarks,
      portalUrl: getSiteBaseUrl(),
    }),
  });
}

export async function notifyRequestCompleted(params: {
  to: string;
  fullName: string;
  referenceNo: string;
  serviceLabel: string;
  ticketCode: string;
  amountReceived: number | null;
}): Promise<EmailSendResult> {
  return sendTransactionalEmail({
    to: params.to,
    content: buildRequestCompletedEmail({
      fullName: params.fullName,
      referenceNo: params.referenceNo,
      serviceLabel: params.serviceLabel,
      ticketCode: params.ticketCode,
      amountReceived: params.amountReceived,
      portalUrl: getSiteBaseUrl(),
    }),
  });
}

export async function notifyAccountLockedSecurityAlert(params: {
  to: string;
  fullName: string;
  lockoutTier: number;
  requiresOtpReset: boolean;
  remainingMinutes: number;
  deviceLabel: string;
  ipMasked: string | null;
}): Promise<EmailSendResult> {
  const occurredAtLabel = new Date().toLocaleString("en-PH", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

  return sendTransactionalEmail({
    to: params.to,
    content: buildAccountLockedSecurityEmail({
      fullName: params.fullName,
      lockoutTier: params.lockoutTier,
      requiresOtpReset: params.requiresOtpReset,
      remainingMinutes: params.remainingMinutes,
      deviceLabel: params.deviceLabel,
      ipMasked: params.ipMasked,
      occurredAtLabel,
      portalUrl: getSiteBaseUrl(),
    }),
  });
}
