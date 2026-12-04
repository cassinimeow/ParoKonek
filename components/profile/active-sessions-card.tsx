"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Laptop,
  Loader2,
  LogOut,
  Monitor,
  ShieldCheck,
  Smartphone,
  Tablet,
} from "lucide-react";
import {
  revokeAllOtherSessionsAction,
  revokeDeviceSessionAction,
} from "@/lib/actions/sessions";
import { formatManilaTimestamp } from "@/lib/utils/requests-display";
import type { DeviceType } from "@/types/database";

export interface ActiveSessionItem {
  sessionId: string;
  deviceLabel: string;
  deviceType: DeviceType;
  browserName: string;
  osName: string;
  ipMasked: string | null;
  createdAt: string;
  lastSeenAt: string;
  isCurrent: boolean;
}

type ConfirmTarget =
  | { kind: "single"; session: ActiveSessionItem }
  | { kind: "others"; otherCount: number };

function DeviceTypeIcon({
  deviceType,
  className,
}: {
  deviceType: DeviceType;
  className?: string;
}): React.ReactElement {
  switch (deviceType) {
    case "mobile":
      return <Smartphone className={className} aria-hidden="true" />;
    case "tablet":
      return <Tablet className={className} aria-hidden="true" />;
    case "desktop":
      return <Laptop className={className} aria-hidden="true" />;
    default:
      return <Monitor className={className} aria-hidden="true" />;
  }
}

/**
 * Displays active authenticated devices for `/profile` with remote sign-out
 * for individual sessions or all other devices via a native `<dialog>` modal.
 */
export function ActiveSessionsCard({
  sessions,
  currentSessionId,
}: {
  sessions: ActiveSessionItem[];
  currentSessionId: string | null;
}): React.ReactElement {
  const router = useRouter();
  const dialogRef = React.useRef<HTMLDialogElement | null>(null);
  const dialogHeadingId = React.useId();
  const dialogDescId = React.useId();

  const [items, setItems] = React.useState<ActiveSessionItem[]>(sessions);
  const [confirmTarget, setConfirmTarget] =
    React.useState<ConfirmTarget | null>(null);
  const [busyAction, setBusyAction] = React.useState<string | null>(null);
  const [feedback, setFeedback] = React.useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  React.useEffect(() => {
    setItems(sessions);
  }, [sessions]);

  // Progressive fallback for browsers without `<dialog closedby="any">`
  React.useEffect(() => {
    const dialogEl = dialogRef.current;
    if (!dialogEl || "closedBy" in HTMLDialogElement.prototype) return;

    const isOutside = (e: PointerEvent) => {
      const rect = dialogEl.getBoundingClientRect();
      return (
        e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom
      );
    };

    let pressedOutside = false;
    const handlePointerDown = (e: PointerEvent) => {
      pressedOutside = dialogEl.open && isOutside(e);
    };
    const handlePointerUp = (e: PointerEvent) => {
      if (pressedOutside && dialogEl.open && isOutside(e)) {
        dialogEl.close("cancel");
      }
      pressedOutside = false;
    };

    dialogEl.addEventListener("pointerdown", handlePointerDown);
    dialogEl.addEventListener("pointerup", handlePointerUp);
    return () => {
      dialogEl.removeEventListener("pointerdown", handlePointerDown);
      dialogEl.removeEventListener("pointerup", handlePointerUp);
    };
  }, []);

  const otherSessionsCount = items.filter((s) => !s.isCurrent).length;

  const openConfirmModal = (target: ConfirmTarget) => {
    setConfirmTarget(target);
    const dialogEl = dialogRef.current;
    if (dialogEl && !dialogEl.open) {
      dialogEl.returnValue = "";
      dialogEl.showModal();
    }
  };

  const closeConfirmModal = () => {
    const dialogEl = dialogRef.current;
    if (dialogEl?.open) {
      dialogEl.close("cancel");
    }
    setConfirmTarget(null);
  };

  const executeConfirmedRevocation = async () => {
    if (!confirmTarget || busyAction) return;
    const target = confirmTarget;
    setFeedback(null);

    if (target.kind === "single") {
      setBusyAction(target.session.sessionId);
      const res = await revokeDeviceSessionAction({
        sessionId: target.session.sessionId,
      });
      setBusyAction(null);
      closeConfirmModal();

      if (!res.success) {
        setFeedback({ type: "error", message: res.message });
        return;
      }

      if (res.signedOutSelf) {
        window.location.assign("/?auth=login");
        return;
      }

      setItems((prev) =>
        prev.filter((item) => item.sessionId !== target.session.sessionId)
      );
      setFeedback({ type: "success", message: res.message });
      router.refresh();
      return;
    }

    setBusyAction("others");
    const res = await revokeAllOtherSessionsAction();
    setBusyAction(null);
    closeConfirmModal();

    if (!res.success) {
      setFeedback({ type: "error", message: res.message });
      return;
    }

    setItems((prev) => prev.filter((item) => item.isCurrent));
    setFeedback({ type: "success", message: res.message });
    router.refresh();
  };

  return (
    <section
      aria-labelledby="active-devices-heading"
      className="space-y-4 rounded-xl border border-border bg-card p-6 shadow-xs"
    >
      <div className="flex flex-col justify-between gap-3 border-b border-border pb-4 sm:flex-row sm:items-center">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
            <h2 id="active-devices-heading" className="text-base font-bold">
              Active Devices &amp; Sessions
            </h2>
          </div>
          <p className="text-xs text-muted-foreground">
            Review browsers signed in to your account and remotely sign out any
            device you no longer use or recognize.
          </p>
        </div>

        {otherSessionsCount > 0 && (
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() =>
              openConfirmModal({
                kind: "others",
                otherCount: otherSessionsCount,
              })
            }
            className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-destructive/40 bg-destructive/10 px-3.5 text-xs font-semibold text-destructive transition-colors hover:bg-destructive/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
          >
            {busyAction === "others" ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            <span>Log Out All Other Devices</span>
          </button>
        )}
      </div>

      {feedback && (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          aria-live="polite"
          className={`flex items-start gap-2 rounded-lg border px-3.5 py-2.5 text-xs font-medium ${
            feedback.type === "error"
              ? "border-destructive/40 bg-destructive/10 text-destructive"
              : "border-success/40 bg-success/10 text-success"
          }`}
        >
          {feedback.type === "error" ? (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          <span>{feedback.message}</span>
        </div>
      )}

      {items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-muted/20 p-6 text-center text-xs text-muted-foreground">
          {currentSessionId
            ? "Active device details will appear here once session tracking finishes syncing."
            : "Your current session could not be correlated with a device record yet."}
        </div>
      ) : (
        <ul
          aria-label="Signed-in devices"
          data-testid="active-sessions-list"
          className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-background"
        >
          {items.map((session) => {
            const isWorking = busyAction === session.sessionId;
            return (
              <li
                key={session.sessionId}
                data-session-id={session.sessionId}
                className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center"
              >
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-secondary/70 text-primary">
                    <DeviceTypeIcon
                      deviceType={session.deviceType}
                      className="h-5 w-5"
                    />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-foreground">
                        {session.deviceLabel}
                      </span>
                      {session.isCurrent && (
                        <span className="inline-flex items-center rounded-md bg-success/15 px-2.5 py-0.5 text-xs font-semibold text-success">
                          Current Device
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      <span>Last active {formatManilaTimestamp(session.lastSeenAt)}</span>
                      {session.ipMasked ? ` · ${session.ipMasked}` : ""}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Signed in {formatManilaTimestamp(session.createdAt)}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => openConfirmModal({ kind: "single", session })}
                  className="inline-flex min-h-9 shrink-0 items-center justify-center gap-1.5 rounded-md border border-border bg-card px-3 text-xs font-semibold text-foreground transition-colors hover:border-destructive/40 hover:bg-destructive/10 hover:text-destructive focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
                >
                  {isWorking ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>
                    {session.isCurrent
                      ? "Sign Out Here"
                      : "Sign Out Device"}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <dialog
        ref={dialogRef}
        aria-labelledby={dialogHeadingId}
        aria-describedby={dialogDescId}
        {...({ closedby: "any" } as Record<string, string>)}
        onClose={(e) => {
          const dialogEl = e.currentTarget;
          if (dialogEl.returnValue === "confirm") {
            dialogEl.returnValue = "";
            void executeConfirmedRevocation();
            return;
          }
          dialogEl.returnValue = "";
          setConfirmTarget(null);
        }}
        className="pk-dialog-animated m-auto w-[min(calc(100vw-2rem),26rem)] rounded-2xl border border-border bg-card p-6 text-foreground shadow-xl"
      >
        <div className="space-y-4">
          <div className="space-y-1.5">
            <h2 id={dialogHeadingId} className="font-display text-lg font-bold text-foreground">
              {confirmTarget?.kind === "others"
                ? "Sign Out All Other Devices?"
                : confirmTarget?.session.isCurrent
                ? "Sign Out of This Device?"
                : "Sign Out Remote Device?"}
            </h2>
            <p id={dialogDescId} className="text-sm text-muted-foreground">
              {confirmTarget?.kind === "others"
                ? `This will end ${confirmTarget.otherCount} other signed-in ${
                    confirmTarget.otherCount === 1 ? "session" : "sessions"
                  } immediately and keep only your current browser signed in.`
                : confirmTarget?.session.isCurrent
                ? "This signs you out on this browser only; your other signed-in devices stay active."
                : confirmTarget
                ? `"${confirmTarget.session.deviceLabel}" will lose portal access on its next request and will need your email and 4-digit MPIN to sign back in.`
                : ""}
            </p>
          </div>

          <form
            method="dialog"
            className="flex flex-wrap items-center justify-end gap-2.5 pt-2"
          >
            <button
              type="submit"
              value="cancel"
              autoFocus
              disabled={busyAction !== null}
              className="inline-flex h-10 items-center justify-center rounded-lg border border-border bg-background px-4 text-xs font-semibold text-foreground transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              Cancel
            </button>
            <button
              type="submit"
              value="confirm"
              disabled={busyAction !== null}
              className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-destructive px-4 text-xs font-semibold text-destructive-foreground shadow-xs transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {confirmTarget?.kind === "others"
                  ? "Confirm Sign Out Others"
                  : confirmTarget?.session.isCurrent
                  ? "Sign Out"
                  : "Confirm Device Sign Out"}
              </span>
            </button>
          </form>
        </div>
      </dialog>
    </section>
  );
}
