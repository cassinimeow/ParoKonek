import { PARISH_INFO } from "@/lib/constants/parish";

export interface EmailMessageContent {
  subject: string;
  html: string;
  text: string;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function wrapEmailHtml(params: {
  heading: string;
  greetingName: string;
  intro: string;
  detailsRows: Array<{ label: string; value: string }>;
  callout?: string;
  ctaLabel: string;
  ctaUrl: string;
}): string {
  const rowsHtml = params.detailsRows
    .map(
      (row) => `
        <tr>
          <td style="padding: 8px 12px; font-size: 13px; color: #685a53; border-bottom: 1px solid #e4dacb; width: 38%;">
            <strong>${escapeHtml(row.label)}</strong>
          </td>
          <td style="padding: 8px 12px; font-size: 13px; color: #221a17; border-bottom: 1px solid #e4dacb;">
            ${escapeHtml(row.value)}
          </td>
        </tr>
      `
    )
    .join("");

  const calloutHtml = params.callout
    ? `
      <div style="margin: 16px 0; padding: 12px 14px; background-color: #f7edd3; border-left: 4px solid #7b1e2b; border-radius: 6px; font-size: 13px; color: #221a17;">
        ${escapeHtml(params.callout)}
      </div>
    `
    : "";

  return `<!DOCTYPE html>
<html lang="en">
  <body style="margin: 0; padding: 24px; background-color: #fbf8f3; font-family: Arial, Helvetica, sans-serif; color: #221a17;">
    <div style="max-width: 580px; margin: 0 auto; background-color: #ffffff; border: 1px solid #e4dacb; border-radius: 12px; overflow: hidden;">
      <div style="background-color: #7b1e2b; padding: 18px 24px; color: #ffffff;">
        <p style="margin: 0; font-size: 12px; letter-spacing: 0.08em; text-transform: uppercase; color: #f5e9c8;">
          ${escapeHtml(PARISH_INFO.systemName)} · ${escapeHtml(PARISH_INFO.name)}
        </p>
        <h1 style="margin: 6px 0 0; font-size: 20px; line-height: 1.3;">
          ${escapeHtml(params.heading)}
        </h1>
      </div>
      <div style="padding: 24px;">
        <p style="margin: 0 0 12px; font-size: 14px;">
          Magandang araw, <strong>${escapeHtml(params.greetingName)}</strong>!
        </p>
        <p style="margin: 0 0 16px; font-size: 14px; line-height: 1.5; color: #4a3f3a;">
          ${escapeHtml(params.intro)}
        </p>
        <table role="presentation" cellspacing="0" cellpadding="0" style="width: 100%; border-collapse: collapse; margin-bottom: 16px; border: 1px solid #e4dacb; border-radius: 8px;">
          ${rowsHtml}
        </table>
        ${calloutHtml}
        <div style="margin: 20px 0 8px;">
          <a href="${escapeHtml(params.ctaUrl)}" style="display: inline-block; background-color: #7b1e2b; color: #ffffff; text-decoration: none; padding: 10px 18px; border-radius: 8px; font-size: 13px; font-weight: bold;">
            ${escapeHtml(params.ctaLabel)}
          </a>
        </div>
      </div>
      <div style="padding: 14px 24px; background-color: #f1ece4; font-size: 12px; color: #685a53;">
        <p style="margin: 0;">
          ${escapeHtml(PARISH_INFO.name)} · ${escapeHtml(PARISH_INFO.contact.landline)} · ${escapeHtml(PARISH_INFO.contact.mobile)}
        </p>
        <p style="margin: 4px 0 0;">
          Office Hours: ${escapeHtml(PARISH_INFO.officeHours.daysLabel)}, ${escapeHtml(PARISH_INFO.officeHours.hoursLabel)} (Lunch: ${escapeHtml(PARISH_INFO.officeHours.lunchBreakLabel)})
        </p>
      </div>
    </div>
  </body>
</html>`;
}

export function buildRequestSubmittedEmail(params: {
  fullName: string;
  referenceNo: string;
  serviceLabel: string;
  portalUrl: string;
}): EmailMessageContent {
  const intro = `We have received your ${params.serviceLabel} request. Parish staff will inspect your details and uploaded documents shortly.`;
  const ticketUrl = `${params.portalUrl}/ticket`;

  return {
    subject: `[ParoKonek] Request Received (${params.referenceNo})`,
    html: wrapEmailHtml({
      heading: "Service Request Submitted",
      greetingName: params.fullName,
      intro,
      detailsRows: [
        { label: "Reference Number", value: params.referenceNo },
        { label: "Service", value: params.serviceLabel },
        { label: "Current Status", value: "Pending Staff Review" },
      ],
      callout:
        "Please watch for your approval email containing your single-use QR claim ticket before visiting the parish office.",
      ctaLabel: "Track Request in Portal",
      ctaUrl: ticketUrl,
    }),
    text: `Magandang araw, ${params.fullName}!\n\n${intro}\n\nReference Number: ${params.referenceNo}\nService: ${params.serviceLabel}\nStatus: Pending Staff Review\n\nTrack your request: ${ticketUrl}`,
  };
}

export function buildRequestApprovedEmail(params: {
  fullName: string;
  referenceNo: string;
  serviceLabel: string;
  claimDateLabel: string;
  ticketCode: string;
  validUntilLabel: string;
  portalUrl: string;
}): EmailMessageContent {
  const intro = `Good news! Your ${params.serviceLabel} request has been approved and your single-use QR claim ticket has been issued.`;
  const ticketUrl = `${params.portalUrl}/ticket`;

  return {
    subject: `[ParoKonek] Approved · Ready to Claim (${params.referenceNo})`,
    html: wrapEmailHtml({
      heading: "Request Approved — QR Ticket Issued",
      greetingName: params.fullName,
      intro,
      detailsRows: [
        { label: "Reference Number", value: params.referenceNo },
        { label: "Ticket Code", value: params.ticketCode },
        { label: "Service", value: params.serviceLabel },
        { label: "Scheduled Claim Date", value: params.claimDateLabel },
        { label: "Ticket Valid Until", value: params.validUntilLabel },
      ],
      callout:
        "Please visit the parish office on your scheduled claim date, open My Ticket to present your QR code (or printable ticket code) together with your valid government ID, and settle applicable counter fees/donations in person.",
      ctaLabel: "View My QR Ticket Pass",
      ctaUrl: ticketUrl,
    }),
    text: `Magandang araw, ${params.fullName}!\n\n${intro}\n\nReference Number: ${params.referenceNo}\nTicket Code: ${params.ticketCode}\nScheduled Claim Date: ${params.claimDateLabel}\nValid Until: ${params.validUntilLabel}\n\nOpen My Ticket to show or print your QR code: ${ticketUrl}`,
  };
}

export function buildRequestReturnedEmail(params: {
  fullName: string;
  referenceNo: string;
  serviceLabel: string;
  remarks: string;
  portalUrl: string;
  requiresDocumentUpload?: boolean;
}): EmailMessageContent {
  const requiresDoc = params.requiresDocumentUpload ?? true;
  const intro = requiresDoc
    ? `Your ${params.serviceLabel} request was returned by parish staff because an uploaded requirement needs correction or re-upload.`
    : `Your ${params.serviceLabel} request was returned by parish staff because some intention details or schedule selections need an update.`;
  const ticketUrl = `${params.portalUrl}/ticket`;

  return {
    subject: requiresDoc
      ? `[ParoKonek] Action Needed: Re-upload Requested (${params.referenceNo})`
      : `[ParoKonek] Action Needed: Update Request (${params.referenceNo})`,
    html: wrapEmailHtml({
      heading: "Action Needed on Your Request",
      greetingName: params.fullName,
      intro,
      detailsRows: [
        { label: "Reference Number", value: params.referenceNo },
        { label: "Service", value: params.serviceLabel },
        { label: "Status", value: "Returned for Corrections" },
        { label: "Staff Remarks", value: params.remarks },
      ],
      callout: requiresDoc
        ? "Please sign in to ParoKonek and open My Ticket to upload a clearer or updated document."
        : "Please sign in to ParoKonek and open My Ticket to edit and resubmit your Mass Intention details.",
      ctaLabel: requiresDoc
        ? "Upload Updated Document"
        : "Update & Resubmit Request",
      ctaUrl: ticketUrl,
    }),
    text: requiresDoc
      ? `Magandang araw, ${params.fullName}!\n\n${intro}\n\nReference Number: ${params.referenceNo}\nStaff Remarks: ${params.remarks}\n\nRe-upload your document here: ${ticketUrl}`
      : `Magandang araw, ${params.fullName}!\n\n${intro}\n\nReference Number: ${params.referenceNo}\nStaff Remarks: ${params.remarks}\n\nUpdate and resubmit your request here: ${ticketUrl}`,
  };
}

export function buildRequestDeclinedEmail(params: {
  fullName: string;
  referenceNo: string;
  serviceLabel: string;
  remarks: string;
  portalUrl: string;
}): EmailMessageContent {
  const intro = `We are sorry to inform you that your ${params.serviceLabel} request could not be approved.`;
  const ticketUrl = `${params.portalUrl}/ticket`;

  return {
    subject: `[ParoKonek] Request Update (${params.referenceNo})`,
    html: wrapEmailHtml({
      heading: "Service Request Declined",
      greetingName: params.fullName,
      intro,
      detailsRows: [
        { label: "Reference Number", value: params.referenceNo },
        { label: "Service", value: params.serviceLabel },
        { label: "Status", value: "Declined" },
        { label: "Staff Remarks", value: params.remarks },
      ],
      callout:
        "If you have questions or would like to submit a new request with updated details, please coordinate with the parish office.",
      ctaLabel: "View Request History",
      ctaUrl: ticketUrl,
    }),
    text: `Magandang araw, ${params.fullName}!\n\n${intro}\n\nReference Number: ${params.referenceNo}\nStaff Remarks: ${params.remarks}\n\nView details: ${ticketUrl}`,
  };
}

export function buildRequestCompletedEmail(params: {
  fullName: string;
  referenceNo: string;
  serviceLabel: string;
  ticketCode: string;
  amountReceived: number | null;
  portalUrl: string;
}): EmailMessageContent {
  const intro = `Salamat! Your ${params.serviceLabel} ticket has been claimed and verified at the Nuestra Señora de Salvacion Parish office.`;
  const ticketUrl = `${params.portalUrl}/ticket`;

  const rows: Array<{ label: string; value: string }> = [
    { label: "Reference Number", value: params.referenceNo },
    { label: "Ticket Code", value: params.ticketCode },
    { label: "Service", value: params.serviceLabel },
    { label: "Status", value: "Completed" },
  ];

  if (typeof params.amountReceived === "number") {
    rows.push({
      label: "Counter Settlement Recorded",
      value: `PHP ${params.amountReceived.toFixed(2)}`,
    });
  }

  return {
    subject: `[ParoKonek] Claim Completed (${params.referenceNo})`,
    html: wrapEmailHtml({
      heading: "Parish Claim Completed",
      greetingName: params.fullName,
      intro,
      detailsRows: rows,
      ctaLabel: "View Transaction History",
      ctaUrl: ticketUrl,
    }),
    text: `Magandang araw, ${params.fullName}!\n\n${intro}\n\nReference Number: ${params.referenceNo}\nTicket Code: ${params.ticketCode}\nStatus: Completed\n\nView history: ${ticketUrl}`,
  };
}

export function buildAccountLockedSecurityEmail(params: {
  fullName: string;
  lockoutTier: number;
  requiresOtpReset: boolean;
  remainingMinutes: number;
  deviceLabel: string;
  ipMasked: string | null;
  occurredAtLabel: string;
  portalUrl: string;
}): EmailMessageContent {
  const resetUrl = `${params.portalUrl}/?auth=login`;
  const lockStatusText = params.requiresOtpReset
    ? "Email OTP verification required before next login (15 failed attempts)"
    : `Temporarily locked for ${params.remainingMinutes} minutes (Tier ${params.lockoutTier})`;

  const intro = params.requiresOtpReset
    ? "We noticed 15 consecutive failed 4-digit MPIN attempts on your ParoKonek account. To protect your parish records, passwordless Email OTP recovery via Forgot MPIN is now required to unlock your account."
    : `We temporarily paused logins on your ParoKonek account for ${params.remainingMinutes} minutes after repeated incorrect 4-digit MPIN attempts.`;

  const detailsRows: Array<{ label: string; value: string }> = [
    { label: "Protection Status", value: lockStatusText },
    { label: "Detected At (Manila)", value: params.occurredAtLabel },
    { label: "Attempt Device", value: params.deviceLabel },
  ];

  if (params.ipMasked) {
    detailsRows.push({ label: "Network (Masked)", value: params.ipMasked });
  }

  return {
    subject: "[ParoKonek Security] Unusual MPIN Login Attempts Detected",
    html: wrapEmailHtml({
      heading: "Account Security Notice",
      greetingName: params.fullName,
      intro,
      detailsRows,
      callout:
        "If this was not you, open ParoKonek, choose Log In -> Forgot MPIN? to set a new 4-digit MPIN, and review your Active Device Sessions on your Profile page.",
      ctaLabel: "Open ParoKonek Security",
      ctaUrl: resetUrl,
    }),
    text: `Magandang araw, ${params.fullName}!\n\n${intro}\n\nStatus: ${lockStatusText}\nDetected At: ${params.occurredAtLabel}\nDevice: ${params.deviceLabel}${params.ipMasked ? `\nNetwork: ${params.ipMasked}` : ""}\n\nIf this was not you, use Forgot MPIN? at ${resetUrl} to set a new 4-digit MPIN and sign out unrecognized devices.`,
  };
}
