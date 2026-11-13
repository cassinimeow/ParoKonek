"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

/**
 * Subscribes to live service_requests updates for the signed-in parishioner
 * and refreshes the Server Component view automatically on approval/return/scan.
 */
export function TicketRealtimeSync({
  userId,
}: {
  userId: string;
}): null {
  const router = useRouter();

  React.useEffect(() => {
    let isMounted = true;
    let supabase: ReturnType<typeof createClient> | null = null;

    try {
      supabase = createClient();
    } catch {
      return;
    }

    const channel = supabase
      .channel(`parishioner-requests-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "service_requests",
          filter: `user_id=eq.${userId}`,
        },
        () => {
          if (isMounted) {
            router.refresh();
          }
        }
      )
      .subscribe();

    return () => {
      isMounted = false;
      if (supabase) {
        void supabase.removeChannel(channel);
      }
    };
  }, [router, userId]);

  return null;
}
