"use client";

import * as React from "react";
import { useRouter } from "next/navigation";

const STALL_POLL_INTERVAL_MS = 100;
const MAX_STALL_RECOVERY_TICKS = 30;
const QUEUED_TAIL_DELAYS_MS = [180, 450] as const;

/**
 * Wraps `router.refresh()` with concurrent-transition stall recovery.
 *
 * In React 19 + Next.js 15 App Router, a streamed Flight RSC chunk can reach
 * `"resolved_model"` while React yields between Suspense boundaries. React
 * attaches its ping listener inside `RenderContext`, `Chunk.prototype.then`
 * resolves synchronously via `pingSuspendedRoot`, and `markRootSuspended` clears
 * `pingedLanes` — leaving the transition permanently stalled until another
 * update (`markRootUpdated`) clears `suspendedLanes` on the shared FiberRoot.
 *
 * Triggering a lightweight leaf state update on `DefaultLane` clears stale
 * `suspendedLanes` without starting another network fetch so the already-fetched
 * RSC payload commits immediately.
 */
export function useResilientRefresh(): () => void {
  const router = useRouter();
  const [isPending, startRefreshTransition] = React.useTransition();
  const [, setTransitionNonce] = React.useState(0);
  const [, setWakeupTick] = React.useState(0);
  const tailTimersRef = React.useRef<number[]>([]);

  const clearTailTimers = React.useCallback(() => {
    for (const timerId of tailTimersRef.current) {
      window.clearTimeout(timerId);
    }
    tailTimersRef.current = [];
  }, []);

  React.useEffect(() => {
    return () => {
      clearTailTimers();
    };
  }, [clearTailTimers]);

  React.useEffect(() => {
    if (!isPending) return;

    let ticks = 0;
    const intervalId = window.setInterval(() => {
      ticks += 1;
      setWakeupTick((tick) => tick + 1);
      if (ticks >= MAX_STALL_RECOVERY_TICKS) {
        window.clearInterval(intervalId);
      }
    }, STALL_POLL_INTERVAL_MS);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [isPending]);

  return React.useCallback(() => {
    clearTailTimers();
    tailTimersRef.current = QUEUED_TAIL_DELAYS_MS.map((delayMs) =>
      window.setTimeout(() => {
        setWakeupTick((tick) => tick + 1);
      }, delayMs),
    );

    startRefreshTransition(() => {
      setTransitionNonce((nonce) => nonce + 1);
      router.refresh();
    });
  }, [clearTailTimers, router]);
}
