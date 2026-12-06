"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  CalendarDays,
  Camera,
  CameraOff,
  CheckCircle2,
  Clock,
  ExternalLink,
  ImageUp,
  Loader2,
  Mail,
  Phone,
  QrCode,
  RotateCcw,
  Search,
  ShieldCheck,
  User,
} from "lucide-react";
import {
  formatIntentionTypeLabel,
  formatManilaTimestamp,
  formatRequestStatus,
  formatServiceTypeLabel,
  isCertificateServiceType,
  readCertificateSubjectName,
  readMassIntentionEntries,
  readPayloadString,
  TICKET_STATUS_BADGE,
} from "@/lib/utils/requests-display";
import { formatReadableDate } from "@/lib/utils/scheduling";
import type {
  TicketValidateApiResponse,
  ValidatedTicketPayload,
} from "@/lib/validations/tickets";
import type { Html5Qrcode } from "html5-qrcode";

const QR_READER_ELEMENT_ID = "parokonek-qr-reader";

export function QrScannerPanel({
  initialCode = "",
}: {
  initialCode?: string;
} = {}): React.ReactElement {
  const router = useRouter();
  const scannerRef = React.useRef<Html5Qrcode | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const manualInputRef = React.useRef<HTMLInputElement | null>(null);

  const [cameraActive, setCameraActive] = React.useState(false);
  const [cameraBusy, setCameraBusy] = React.useState(false);
  const [cameraError, setCameraError] = React.useState<string | null>(null);

  const [manualCode, setManualCode] = React.useState(initialCode);
  const [lookingUp, setLookingUp] = React.useState(false);
  const [lookupError, setLookupError] = React.useState<string | null>(null);

  const [result, setResult] = React.useState<ValidatedTicketPayload | null>(
    null
  );
  const [confirmIdVerified, setConfirmIdVerified] = React.useState(false);
  const [amountInput, setAmountInput] = React.useState("");
  const [claiming, setClaiming] = React.useState(false);
  const [claimError, setClaimError] = React.useState<string | null>(null);

  const stopCamera = React.useCallback(async () => {
    const instance = scannerRef.current;
    if (!instance) {
      setCameraActive(false);
      return;
    }

    try {
      const { Html5QrcodeScannerState } = await import("html5-qrcode");
      const state = instance.getState();
      if (
        state === Html5QrcodeScannerState.SCANNING ||
        state === Html5QrcodeScannerState.PAUSED
      ) {
        await instance.stop();
      }
      instance.clear();
    } catch {
      // Ignore stop errors during unmount or already-stopped scanner
    } finally {
      scannerRef.current = null;
      setCameraActive(false);
    }
  }, []);

  React.useEffect(() => {
    return () => {
      void stopCamera();
    };
  }, [stopCamera]);

  const performLookup = React.useCallback(async (rawCode: string) => {
    const trimmed = rawCode.trim();
    if (!trimmed) {
      setLookupError("Please enter or scan a ticket code.");
      return;
    }

    setLookupError(null);
    setClaimError(null);
    setConfirmIdVerified(false);
    setAmountInput("");
    setLookingUp(true);

    try {
      const res = await fetch("/api/tickets/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "lookup",
          code: trimmed,
        }),
      });

      const body = (await res.json()) as TicketValidateApiResponse;

      if (!body.payload) {
        setResult(null);
        setLookupError(body.message || "Could not look up that ticket.");
        return;
      }

      setResult(body.payload);
      setManualCode(body.payload.ticket.ticketCode);
    } catch {
      setLookupError(
        "Network error while validating ticket. Please check your connection and try again."
      );
    } finally {
      setLookingUp(false);
    }
  }, []);

  const initialLookupRanRef = React.useRef(false);
  React.useEffect(() => {
    const trimmed = initialCode.trim();
    if (!trimmed || initialLookupRanRef.current) return;
    initialLookupRanRef.current = true;
    setManualCode(trimmed);
    void performLookup(trimmed);
  }, [initialCode, performLookup]);

  const handleStartCamera = async () => {
    setCameraError(null);
    setCameraBusy(true);

    try {
      await stopCamera();
      const {
        Html5Qrcode,
        Html5QrcodeSupportedFormats,
      } = await import("html5-qrcode");

      const instance = new Html5Qrcode(QR_READER_ELEMENT_ID, {
        verbose: false,
        formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
      });
      scannerRef.current = instance;

      const scanConfig = {
        fps: 10,
        qrbox: { width: 220, height: 220 },
      };

      const onDecoded = (decodedText: string) => {
        void stopCamera().then(() => performLookup(decodedText));
      };

      const onScanFailure = () => {
        // Frame did not contain a readable QR code; keep scanning quietly
      };

      try {
        await instance.start(
          { facingMode: "environment" },
          scanConfig,
          onDecoded,
          onScanFailure
        );
      } catch {
        const cameras = await Html5Qrcode.getCameras();
        if (cameras.length === 0) {
          throw new Error(
            "No camera detected. You can use the Manual Ticket Lookup or Scan Image File below."
          );
        }
        await instance.start(
          cameras[0].id,
          scanConfig,
          onDecoded,
          onScanFailure
        );
      }

      setCameraActive(true);
    } catch (err) {
      await stopCamera();
      const message =
        err instanceof Error
          ? err.message
          : "Unable to access camera. Check browser permissions or use manual code lookup.";
      setCameraError(message);
    } finally {
      setCameraBusy(false);
    }
  };

  const handleScanImageFile = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setCameraError(null);
    setLookupError(null);
    setLookingUp(true);

    try {
      await stopCamera();
      const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import(
        "html5-qrcode"
      );
      const instance = new Html5Qrcode(QR_READER_ELEMENT_ID, {
        verbose: false,
        formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
      });
      const decodedText = await instance.scanFile(file, false);
      instance.clear();
      await performLookup(decodedText);
    } catch {
      setLookupError(
        "Could not read a valid QR code from that image. Please try another screenshot or type the code manually."
      );
      setLookingUp(false);
    }
  };

  const handleManualSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void performLookup(manualCode);
  };

  const handleConfirmClaim = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();
    if (!result) return;

    setClaimError(null);

    if (!confirmIdVerified) {
      setClaimError(
        "Please confirm that you inspected the claimant's physical government ID."
      );
      return;
    }

    let parsedAmount: number | null = null;
    if (amountInput.trim().length > 0) {
      const numeric = Number(amountInput.trim());
      if (Number.isNaN(numeric) || numeric < 0) {
        setClaimError("Amount received must be 0 or greater.");
        return;
      }
      parsedAmount = numeric;
    }

    setClaiming(true);
    try {
      const res = await fetch("/api/tickets/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "claim",
          code: result.ticket.ticketCode,
          confirmIdVerified: true,
          amountReceived: parsedAmount,
        }),
      });

      const body = (await res.json()) as TicketValidateApiResponse;

      if (!res.ok || !body.success || !body.payload) {
        setClaimError(body.message || "Could not complete ticket claim.");
        if (body.payload) {
          setResult(body.payload);
        }
        return;
      }

      setResult(body.payload);
      router.refresh();
    } catch {
      setClaimError("Network error while completing ticket release.");
    } finally {
      setClaiming(false);
    }
  };

  const handleReset = () => {
    setResult(null);
    setManualCode("");
    setLookupError(null);
    setClaimError(null);
    setConfirmIdVerified(false);
    setAmountInput("");
    window.setTimeout(() => {
      manualInputRef.current?.focus();
    }, 0);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* Left: Camera Scanner & Manual Lookup */}
      <section className="space-y-5 lg:col-span-5">
        <div className="rounded-lg border border-border bg-card p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-foreground">
                Camera QR Scanner
              </h2>
              <p className="text-xs text-muted-foreground">
                Point camera at the parishioner&apos;s QR ticket pass
              </p>
            </div>
            {cameraActive ? (
              <button
                type="button"
                onClick={() => void stopCamera()}
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3.5 text-xs font-semibold text-destructive transition-colors hover:bg-destructive/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <CameraOff className="h-4 w-4" aria-hidden="true" />
                Stop Camera
              </button>
            ) : (
              <button
                type="button"
                disabled={cameraBusy}
                onClick={() => void handleStartCamera()}
                className="pk-press inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-4 text-xs font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {cameraBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Camera className="h-4 w-4" aria-hidden="true" />
                )}
                <span>{cameraBusy ? "Starting..." : "Start Camera"}</span>
              </button>
            )}
          </div>

          <div className="relative overflow-hidden rounded-lg border border-border bg-muted/40 min-h-[240px]">
            <div id={QR_READER_ELEMENT_ID} className="w-full" />
            {cameraActive && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-4 z-10 overflow-hidden rounded-md border border-gold/55"
              >
                <div className="pk-scan-beam" />
              </div>
            )}
            {!cameraActive && (
              <div className="flex min-h-[240px] flex-col items-center justify-center p-6 text-center">
                <QrCode
                  className="h-10 w-10 text-muted-foreground"
                  aria-hidden="true"
                />
                <p className="mt-3 text-xs font-medium text-foreground">
                  Camera viewfinder is paused
                </p>
                <p className="mt-1 max-w-xs text-xs text-muted-foreground">
                  Click Start Camera to scan with your device webcam, upload a QR
                  screenshot, or enter the code manually below.
                </p>
              </div>
            )}
          </div>

          {cameraError && (
            <div className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 p-3 text-xs text-foreground">
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-warning"
                aria-hidden="true"
              />
              <span>{cameraError}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => void handleScanImageFile(e)}
              className="sr-only"
              aria-label="Scan QR image file"
            />
            <button
              type="button"
              disabled={lookingUp}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-medium text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <ImageUp className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              <span>Scan QR Image File</span>
            </button>
            <span className="text-xs text-muted-foreground">
              RA 10173: QR encodes ticket token only
            </span>
          </div>
        </div>

        {/* Manual Code / Reference Fallback */}
        <form
          onSubmit={handleManualSubmit}
          className="rounded-lg border border-border bg-card p-5 space-y-3"
        >
          <div>
            <h2 className="text-sm font-bold text-foreground">
              Manual Ticket / Reference Lookup
            </h2>
            <p id="scanner-manual-hint" className="text-xs text-muted-foreground">
              Fallback when camera is unavailable or claimant brings a printed
              code (<code className="font-mono text-foreground">PKT-...</code> or{" "}
              <code className="font-mono text-foreground">PK-...</code>).
            </p>
          </div>

          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <input
                ref={manualInputRef}
                id="scanner-manual-code"
                name="code"
                type="text"
                value={manualCode}
                onChange={(e) => {
                  setLookupError(null);
                  setManualCode(e.target.value);
                }}
                placeholder="PKT-XXXX-XXXX-XXXX or PK-2026-00001"
                aria-label="Ticket code or reference number"
                aria-describedby={
                  lookupError ? "scanner-lookup-error" : "scanner-manual-hint"
                }
                aria-invalid={lookupError ? true : undefined}
                className="h-11 w-full rounded-lg border border-input bg-background pr-3 pl-9 font-mono text-xs uppercase text-foreground placeholder:normal-case placeholder:font-sans placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
            </div>
            <button
              type="submit"
              disabled={lookingUp || !manualCode.trim()}
              className="pk-press inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {lookingUp ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <span>Verify</span>
              )}
            </button>
          </div>

          {lookupError && (
            <div
              id="scanner-lookup-error"
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span>{lookupError}</span>
            </div>
          )}
        </form>
      </section>

      {/* Right: Ticket & Claimant Verification Details */}
      <section className="lg:col-span-7">
        {!result ? (
          <div className="flex h-full min-h-[340px] flex-col items-center justify-center rounded-lg border border-dashed border-border bg-card p-8 text-center">
            <ShieldCheck
              className="h-10 w-10 text-muted-foreground"
              aria-hidden="true"
            />
            <h2 className="mt-3 text-base font-bold text-foreground">
              Awaiting Ticket Scan or Lookup
            </h2>
            <p className="mt-1 max-w-md text-xs leading-relaxed text-muted-foreground">
              Once a QR code or ticket code is scanned, the parishioner&apos;s
              request details, scheduled claim date, and physical ID verification
              checklist will appear here.
            </p>
          </div>
        ) : (
          <div
            key={result.ticket.ticketCode}
            className="pk-step-in rounded-lg border border-border bg-card p-6 space-y-5"
          >
            {/* Top Ticket Banner */}
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-base font-bold text-primary">
                    {result.ticket.ticketCode}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${TICKET_STATUS_BADGE[result.ticket.status]}`}
                  >
                    Ticket: {formatRequestStatus(result.ticket.status)}
                  </span>
                  <span className="rounded-md bg-muted px-2 py-0.5 font-mono text-xs font-semibold text-foreground">
                    {result.request.referenceNo}
                  </span>
                </div>
                <p className="text-sm font-semibold text-foreground">
                  {formatServiceTypeLabel(result.request.serviceType)}
                </p>
              </div>

              <button
                type="button"
                onClick={handleReset}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-background px-3 text-xs font-medium text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Scan Next</span>
              </button>
            </div>

            {/* Eligibility / Status Alert */}
            {result.eligibility === "claimed" && (
              <div className="flex items-start gap-2.5 rounded-xl border border-success/40 bg-success/10 p-4 text-xs">
                <CheckCircle2
                  className="mt-0.5 h-5 w-5 shrink-0 text-success"
                  aria-hidden="true"
                />
                <div className="space-y-0.5">
                  <p className="text-sm font-bold text-success">
                    Claim Completed &amp; Marked Used
                  </p>
                  <p className="text-foreground/85">{result.message}</p>
                </div>
              </div>
            )}

            {result.eligibility === "already_used" && (
              <div className="flex items-start gap-2.5 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-xs text-destructive">
                <AlertCircle
                  className="mt-0.5 h-5 w-5 shrink-0"
                  aria-hidden="true"
                />
                <div className="space-y-1">
                  <p className="font-bold">Already Redeemed (Single-Use)</p>
                  <p>{result.message}</p>
                  {result.ticket.scannedAt && (
                    <p className="text-foreground/80">
                      Scanned on {formatManilaTimestamp(result.ticket.scannedAt)}
                      {result.ticket.scannedByName
                        ? ` by ${result.ticket.scannedByName}`
                        : ""}
                      .
                    </p>
                  )}
                </div>
              </div>
            )}

            {(result.eligibility === "expired" ||
              result.eligibility === "not_approved") && (
              <div className="flex items-start gap-2.5 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-xs text-destructive">
                <AlertCircle
                  className="mt-0.5 h-5 w-5 shrink-0"
                  aria-hidden="true"
                />
                <div>
                  <p className="font-bold">Ticket Not Valid for Release</p>
                  <p className="mt-0.5">{result.message}</p>
                </div>
              </div>
            )}

            {result.eligibility === "valid" && result.isBeforeClaimDate && (
              <div className="flex items-start gap-2.5 rounded-xl border border-warning/40 bg-warning/10 p-3.5 text-xs">
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0 text-warning"
                  aria-hidden="true"
                />
                <div>
                  <p className="font-semibold text-warning">
                    Early Claim Notice
                  </p>
                  <p className="mt-0.5 text-foreground/85">
                    Scheduled claim date is{" "}
                    <strong>
                      {result.request.claimDate
                        ? formatReadableDate(result.request.claimDate)
                        : "TBD"}
                    </strong>{" "}
                    (today is {formatReadableDate(result.todayIso)}). Verify
                    parish office authorization before releasing early.
                  </p>
                </div>
              </div>
            )}

            {/* Parishioner Identity Details (for counter physical ID check) */}
            <div className="grid gap-4 rounded-xl border border-border bg-muted/30 p-4 sm:grid-cols-2 text-xs">
              <div className="space-y-1">
                <p className="font-semibold uppercase tracking-wider text-muted-foreground text-xs">
                  Claimant Identity
                </p>
                <p className="inline-flex items-center gap-1.5 text-sm font-bold text-foreground">
                  <User className="h-4 w-4 text-primary" aria-hidden="true" />
                  {result.parishioner.fullName}
                </p>
                {result.parishioner.email && (
                  <p className="flex items-center gap-1.5 text-muted-foreground">
                    <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                    {result.parishioner.email}
                  </p>
                )}
                {result.parishioner.contactNumber && (
                  <p className="flex items-center gap-1.5 text-muted-foreground">
                    <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                    {result.parishioner.contactNumber}
                  </p>
                )}
              </div>

              <div className="space-y-1">
                <p className="font-semibold uppercase tracking-wider text-muted-foreground text-xs">
                  Schedule &amp; Validity
                </p>
                <p className="flex items-center gap-1.5 text-foreground font-medium">
                  <CalendarDays
                    className="h-3.5 w-3.5 text-primary"
                    aria-hidden="true"
                  />
                  Claim Date:{" "}
                  {result.request.claimDate
                    ? formatReadableDate(result.request.claimDate)
                    : "TBD"}
                </p>
                <p className="flex items-center gap-1.5 text-muted-foreground">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  Valid Until: {formatManilaTimestamp(result.ticket.validUntil)}
                </p>
                <Link
                  href={`/staff/requests/${result.request.id}`}
                  className="inline-flex items-center gap-1 font-semibold text-primary hover:underline pt-1"
                >
                  <span>
                    Inspect Request &amp; Uploaded ID ({result.documentsCount}{" "}
                    {result.documentsCount === 1 ? "file" : "files"})
                  </span>
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </Link>
              </div>
            </div>

            {/* Service Payload Summary */}
            <div className="rounded-lg border border-border bg-background/60 p-4 text-xs space-y-2">
              <p className="font-semibold uppercase tracking-wider text-muted-foreground text-xs">
                Request Details
              </p>
              {isCertificateServiceType(result.request.serviceType) ? (
                <div className="grid gap-2 sm:grid-cols-2">
                  <p>
                    <span className="text-muted-foreground">
                      {result.request.serviceType === "baptismal_cert"
                        ? "Baptized Person: "
                        : "Subject: "}
                    </span>
                    <strong className="text-foreground">
                      {readCertificateSubjectName(result.request.formPayload)}
                    </strong>
                  </p>
                  <p>
                    <span className="text-muted-foreground">Purpose: </span>
                    <span className="text-foreground">
                      {readPayloadString(result.request.formPayload, "purpose")}
                    </span>
                  </p>
                </div>
              ) : (() => {
                const entries = readMassIntentionEntries(
                  result.request.formPayload,
                  { massDate: result.request.massDate }
                );
                if (entries.length > 1) {
                  return (
                    <div className="space-y-2">
                      <p className="font-semibold text-primary">
                        {entries.length} Grouped Mass Intentions
                      </p>
                      <ul className="space-y-1.5">
                        {entries.map((entry, idx) => (
                          <li
                            key={`scan-mi-${idx}`}
                            className="rounded-lg border border-border bg-card p-2"
                          >
                            <p className="font-semibold text-foreground">
                              #{idx + 1} ·{" "}
                              {formatIntentionTypeLabel(entry.intentionType)}
                              {entry.massDate &&
                                ` · ${formatReadableDate(entry.massDate)}`}
                              {entry.massScheduleLabel &&
                                ` (${entry.massScheduleLabel})`}
                            </p>
                            <p className="text-muted-foreground">
                              Names:{" "}
                              <span className="text-foreground">
                                {entry.intentionNames}
                              </span>
                            </p>
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                }
                return (
                  <div className="space-y-1">
                    <p>
                      <span className="text-muted-foreground">Intention: </span>
                      <strong className="text-foreground">
                        {formatIntentionTypeLabel(
                          readPayloadString(
                            result.request.formPayload,
                            "intention_type"
                          )
                        )}
                      </strong>
                      {result.request.massDate &&
                        ` · ${formatReadableDate(result.request.massDate)}`}
                      {result.request.massScheduleLabel &&
                        ` (${result.request.massScheduleLabel})`}
                    </p>
                    <p className="text-muted-foreground">
                      Names:{" "}
                      <span className="text-foreground">
                        {readPayloadString(
                          result.request.formPayload,
                          "intention_names"
                        )}
                      </span>
                    </p>
                  </div>
                );
              })()}
            </div>

            {/* Completion Form (only when valid & unclaimed) */}
            {result.eligibility === "valid" && (
              <form
                onSubmit={handleConfirmClaim}
                className="space-y-4 rounded-xl border border-primary/30 bg-primary/5 p-4"
              >
                <h3 className="text-sm font-bold text-foreground">
                  Counter Release &amp; Settlement
                </h3>

                <div className="space-y-1.5">
                  <label
                    htmlFor="amount-received"
                    className="block text-xs font-medium text-foreground"
                  >
                    Official Fee / Voluntary Donation Received (PHP, optional)
                  </label>
                  <input
                    id="amount-received"
                    name="amountReceived"
                    type="number"
                    min="0"
                    step="0.01"
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    placeholder="e.g. 100.00 (leave blank if settled separately or free)"
                    className="h-11 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                </div>

                <label className="flex items-start gap-2.5 text-xs text-foreground cursor-pointer select-none">
                  <input
                    id="confirm-id-verified"
                    name="confirmIdVerified"
                    type="checkbox"
                    checked={confirmIdVerified}
                    onChange={(e) => {
                      setClaimError(null);
                      setConfirmIdVerified(e.target.checked);
                    }}
                    className="mt-0.5 h-4 w-4 rounded border-input accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                  <span>
                    I confirm I inspected the claimant&apos;s physical government
                    ID, matched it to{" "}
                    <strong>{result.parishioner.fullName}</strong>, and released
                    the certificate / confirmed the Mass intention.
                  </span>
                </label>

                {claimError && (
                  <p role="alert" className="flex items-center gap-1.5 text-xs text-destructive">
                    <AlertCircle
                      className="h-3.5 w-3.5 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{claimError}</span>
                  </p>
                )}

                <button
                  type="submit"
                  disabled={claiming || !confirmIdVerified}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-xs transition-colors hover:bg-primary/90 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {claiming ? (
                    <Loader2
                      className="h-4 w-4 animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>
                    {claiming
                      ? "Completing Claim..."
                      : "Confirm Release & Mark Completed"}
                  </span>
                </button>
              </form>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
