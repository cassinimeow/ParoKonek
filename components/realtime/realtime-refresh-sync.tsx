"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { useResilientRefresh } from "@/components/realtime/use-resilient-refresh";
import { createClient } from "@/lib/supabase/client";
import { getRouteRealtimeConfig } from "@/lib/realtime/route-subscriptions";
import type { UserRole } from "@/types/database";

const REFRESH_DEBOUNCE_MS = 250;

interface RealtimeRefreshSyncProps {
  userId: string | null;
  userRole: UserRole | null;
}

/**
 * Subscribes the active route to relevant Supabase Postgres Changes events and
 * coalesces bursts into a single non-blocking Server Component refresh.
 */
const RECONNECT_BASE_DELAY_MS = 1000;
const RECONNECT_MAX_DELAY_MS = 15000;
const AUTH_WAIT_RETRY_BASE_MS = 1000;
const HIDDEN_CATCHUP_MIN_MS = 4000;
const SESSION_EXPIRY_BUFFER_MS = 10000;

// Module-level sequence guarantees every mount or reconnect gets a unique topic,
// avoiding collisions while an async removeChannel() phx_leave is still in flight.
let nextChannelSequence = 0;

type BrowserSupabaseClient = ReturnType<typeof createClient>;
type BrowserRealtimeChannel = ReturnType<BrowserSupabaseClient["channel"]>;

function isSystemErrorPayload(payload: unknown): boolean {
  if (typeof payload !== "object" || payload === null) {
    return false;
  }
  const status = (payload as { status?: unknown }).status;
  return status === "error";
}

async function resolveRealtimeAccessToken(
  supabase: BrowserSupabaseClient
): Promise<string | null> {
  const {
    data: { session },
    error,
  } = await supabase.auth.getSession();

  if (error || !session?.access_token) {
    return null;
  }

  const expiresAtMs =
    typeof session.expires_at === "number" ? session.expires_at * 1000 : null;

  if (
    expiresAtMs !== null &&
    expiresAtMs <= Date.now() + SESSION_EXPIRY_BUFFER_MS
  ) {
    const {
      data: { session: refreshedSession },
    } = await supabase.auth.refreshSession();

    if (refreshedSession?.access_token) {
      return refreshedSession.access_token;
    }

    // Do not fall back to an already-expired JWT that will fail Realtime RLS.
    return expiresAtMs > Date.now() ? session.access_token : null;
  }

  return session.access_token;
}

export function RealtimeRefreshSync({
  userId,
  userRole,
}: RealtimeRefreshSyncProps): null {
  const pathname = usePathname();
  const triggerRefresh = useResilientRefresh();

  React.useEffect(() => {
    const config = getRouteRealtimeConfig({ pathname, userId, userRole });
    if (!config || config.subscriptions.length === 0) {
      return;
    }

    let supabase: BrowserSupabaseClient;
    try {
      supabase = createClient();
    } catch {
      return;
    }

    const requiresAuth = userId !== null;
    let isMounted = true;
    let isSignedOut = false;
    let isConnecting = false;
    let pendingConnect = false;
    let needsCatchUpRefresh = false;
    let retryAttempt = 0;
    let debounceTimer: number | null = null;
    let retryTimer: number | null = null;
    let hiddenAt: number | null = null;
    let activeChannel: BrowserRealtimeChannel | null = null;
    let joinedToken: string | null = null;
    let latestAuthToken: string | null = null;
    const disposingChannels = new WeakSet<BrowserRealtimeChannel>();

    const clearRetryTimer = () => {
      if (retryTimer !== null) {
        window.clearTimeout(retryTimer);
        retryTimer = null;
      }
    };

    const scheduleRefresh = () => {
      if (!isMounted) return;
      if (debounceTimer !== null) {
        window.clearTimeout(debounceTimer);
      }
      debounceTimer = window.setTimeout(() => {
        debounceTimer = null;
        if (!isMounted) return;
        if (document.querySelector('form[data-submitting="true"]')) return;
        triggerRefresh();
      }, REFRESH_DEBOUNCE_MS);
    };

    const teardownActiveChannel = () => {
      const channelToRemove = activeChannel;
      activeChannel = null;
      joinedToken = null;
      if (!channelToRemove) return;
      disposingChannels.add(channelToRemove);
      void supabase.removeChannel(channelToRemove);
    };

    const scheduleReconnect = (delayOverrideMs?: number) => {
      if (!isMounted || isSignedOut || retryTimer !== null) return;
      const delay =
        delayOverrideMs ??
        Math.min(
          RECONNECT_BASE_DELAY_MS * 2 ** retryAttempt,
          RECONNECT_MAX_DELAY_MS
        );
      retryAttempt = Math.min(retryAttempt + 1, 6);
      retryTimer = window.setTimeout(() => {
        retryTimer = null;
        if (!isMounted || isSignedOut) return;
        void connectChannel();
      }, delay);
    };

    const connectChannel = async () => {
      if (!isMounted || isSignedOut) return;
      if (isConnecting) {
        pendingConnect = true;
        return;
      }

      isConnecting = true;
      clearRetryTimer();

      try {
        // Hydrate and push the session JWT into RealtimeClient BEFORE phx_join
        // is enqueued; otherwise cold page loads join as anon and RLS drops events.
        const token = await resolveRealtimeAccessToken(supabase);
        if (!isMounted || isSignedOut) return;

        if (requiresAuth && !token) {
          needsCatchUpRefresh = true;
          scheduleReconnect(
            Math.min(
              AUTH_WAIT_RETRY_BASE_MS * 2 ** retryAttempt,
              RECONNECT_MAX_DELAY_MS
            )
          );
          return;
        }

        if (token) {
          latestAuthToken = token;
          await supabase.realtime.setAuth(token);
          if (!isMounted || isSignedOut) return;
        }

        teardownActiveChannel();

        nextChannelSequence += 1;
        const channelTopic = `${config.channelName}-${nextChannelSequence}`;
        let channel = supabase.channel(channelTopic);
        const channelJoinToken = token;

        for (const sub of config.subscriptions) {
          channel = channel.on(
            "postgres_changes",
            sub.filter
              ? {
                  event: "*",
                  schema: "public",
                  table: sub.table,
                  filter: sub.filter,
                }
              : {
                  event: "*",
                  schema: "public",
                  table: sub.table,
                },
            scheduleRefresh
          );
        }

        channel = channel.on("system", {}, (payload: unknown) => {
          if (
            !isMounted ||
            disposingChannels.has(channel) ||
            activeChannel !== channel
          ) {
            return;
          }
          if (isSystemErrorPayload(payload)) {
            needsCatchUpRefresh = true;
            teardownActiveChannel();
            scheduleReconnect();
          }
        });

        activeChannel = channel;
        joinedToken = channelJoinToken;

        channel.subscribe((status) => {
          if (
            !isMounted ||
            disposingChannels.has(channel) ||
            activeChannel !== channel
          ) {
            return;
          }

          if (status === "SUBSCRIBED") {
            retryAttempt = 0;
            if (latestAuthToken && latestAuthToken !== joinedToken) {
              joinedToken = latestAuthToken;
              void supabase.realtime.setAuth(latestAuthToken);
            }
            if (needsCatchUpRefresh) {
              needsCatchUpRefresh = false;
              scheduleRefresh();
            }
          } else if (
            status === "CHANNEL_ERROR" ||
            status === "TIMED_OUT" ||
            status === "CLOSED"
          ) {
            needsCatchUpRefresh = true;
            teardownActiveChannel();
            scheduleReconnect();
          }
        });
      } catch {
        needsCatchUpRefresh = true;
        scheduleReconnect();
      } finally {
        isConnecting = false;
        if (pendingConnect && isMounted && !isSignedOut && !activeChannel) {
          pendingConnect = false;
          void connectChannel();
        } else {
          pendingConnect = false;
        }
      }
    };

    const {
      data: { subscription: authSubscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!isMounted) return;

      if (event === "SIGNED_OUT") {
        isSignedOut = true;
        clearRetryTimer();
        teardownActiveChannel();
        latestAuthToken = null;
        return;
      }

      if (
        (event === "INITIAL_SESSION" ||
          event === "SIGNED_IN" ||
          event === "TOKEN_REFRESHED") &&
        session?.access_token
      ) {
        isSignedOut = false;
        latestAuthToken = session.access_token;
        void supabase.realtime.setAuth(session.access_token);

        if (!activeChannel) {
          if (isConnecting) {
            pendingConnect = true;
          } else {
            clearRetryTimer();
            void connectChannel();
          }
        }
      }
    });

    const handleVisibilityOrOnline = (forceCatchUp: boolean) => {
      if (!isMounted || isSignedOut) return;

      void (async () => {
        try {
          const token = await resolveRealtimeAccessToken(supabase);
          if (!isMounted || isSignedOut) return;

          if (token) {
            latestAuthToken = token;
            await supabase.realtime.setAuth(token);
            if (!isMounted || isSignedOut) return;
          }

          const socketAlive =
            supabase.realtime.isConnected() || supabase.realtime.isConnecting();
          const channelHealthy =
            activeChannel !== null &&
            socketAlive &&
            (activeChannel.state === "joined" ||
              activeChannel.state === "joining");

          if (!channelHealthy) {
            needsCatchUpRefresh = true;
            clearRetryTimer();
            void connectChannel();
            return;
          }

          if (forceCatchUp && requiresAuth) {
            scheduleRefresh();
          }
        } catch {
          needsCatchUpRefresh = true;
          scheduleReconnect();
        }
      })();
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        hiddenAt = Date.now();
        return;
      }

      if (document.visibilityState === "visible") {
        const hiddenDuration = hiddenAt !== null ? Date.now() - hiddenAt : 0;
        hiddenAt = null;
        handleVisibilityOrOnline(hiddenDuration >= HIDDEN_CATCHUP_MIN_MS);
      }
    };

    const handleOnline = () => {
      handleVisibilityOrOnline(true);
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("online", handleOnline);

    void connectChannel();

    return () => {
      isMounted = false;
      clearRetryTimer();
      if (debounceTimer !== null) {
        window.clearTimeout(debounceTimer);
        debounceTimer = null;
      }
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("online", handleOnline);
      authSubscription.unsubscribe();
      teardownActiveChannel();
    };
  }, [pathname, triggerRefresh, userId, userRole]);

  return null;
}
