"use client";

import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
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
export function RealtimeRefreshSync({
  userId,
  userRole,
}: RealtimeRefreshSyncProps): null {
  const pathname = usePathname();
  const router = useRouter();
  const channelSeqRef = React.useRef(0);

  React.useEffect(() => {
    const config = getRouteRealtimeConfig({ pathname, userId, userRole });
    if (!config || config.subscriptions.length === 0) {
      return;
    }

    let isMounted = true;
    let debounceTimer: number | null = null;
    let hasSubscribed = false;
    let hadDisconnect = false;
    let supabase: ReturnType<typeof createClient> | null = null;

    try {
      supabase = createClient();
    } catch {
      return;
    }

    const scheduleRefresh = () => {
      if (!isMounted) return;
      if (debounceTimer !== null) {
        window.clearTimeout(debounceTimer);
      }
      debounceTimer = window.setTimeout(() => {
        debounceTimer = null;
        if (!isMounted) return;
        React.startTransition(() => {
          router.refresh();
        });
      }, REFRESH_DEBOUNCE_MS);
    };

    channelSeqRef.current += 1;
    let channel = supabase.channel(`${config.channelName}-${channelSeqRef.current}`);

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

    channel.subscribe((status) => {
      if (!isMounted) return;
      if (
        hasSubscribed &&
        (status === "CHANNEL_ERROR" ||
          status === "TIMED_OUT" ||
          status === "CLOSED")
      ) {
        hadDisconnect = true;
      } else if (status === "SUBSCRIBED") {
        if (hadDisconnect) {
          hadDisconnect = false;
          scheduleRefresh();
        }
        hasSubscribed = true;
      }
    });

    return () => {
      isMounted = false;
      if (debounceTimer !== null) {
        window.clearTimeout(debounceTimer);
      }
      if (supabase) {
        void supabase.removeChannel(channel);
      }
    };
  }, [pathname, router, userId, userRole]);

  return null;
}
