"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { getLiveRevision } from "@/lib/api";
import { LIVE_POLL_MS } from "@/lib/config";
import { queryKeys } from "@/lib/query-keys";

/**
 * Keeps public screens live without sockets: polls the server's change counter
 * every few seconds (one tiny read) and, when it moves, refreshes availability,
 * bookings, settings and the home page content.
 */
export function useLiveUpdates(): void {
  const queryClient = useQueryClient();
  const live = useQuery({ queryKey: queryKeys.live, queryFn: getLiveRevision, refetchInterval: LIVE_POLL_MS });
  const lastRevision = useRef<number | null>(null);
  const revision = live.data?.revision;

  useEffect(() => {
    if (revision === undefined) return;
    if (lastRevision.current !== null && lastRevision.current !== revision) {
      for (const queryKey of [
        queryKeys.unitsSummary,
        queryKeys.games,
        queryKeys.availabilityAll,
        queryKeys.customerBookingsAll,
        queryKeys.publicSettings,
        queryKeys.contentAll,
      ]) {
        void queryClient.invalidateQueries({ queryKey });
      }
    }
    lastRevision.current = revision;
  }, [revision, queryClient]);
}
