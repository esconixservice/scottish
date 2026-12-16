"use client";

import type { IsoDate, UnitType } from "@scottish/shared";
import { type QueryKey, useQueries, useQuery, type UseQueryOptions, type UseQueryResult } from "@tanstack/react-query";
import {
  ApiError,
  getAvailability,
  getBooking,
  getGames,
  getMembershipPlans,
  getOffers,
  getPublicSettings,
  getUnitsSummary,
  lookupBookings,
} from "@/lib/api";
import { LIVE_REFETCH_MS } from "@/lib/config";
import { queryKeys } from "@/lib/query-keys";
import type { SavedBooking } from "@/lib/saved-bookings";
import { useHydrated } from "./use-hydrated";

export function useUnitsSummary() {
  return useLiveQuery({ queryKey: queryKeys.unitsSummary, queryFn: getUnitsSummary, refetchInterval: LIVE_REFETCH_MS });
}

/** Bookable games for the /book picker, with units free right now. */
export function useGames() {
  return useLiveQuery({ queryKey: queryKeys.games, queryFn: getGames, refetchInterval: LIVE_REFETCH_MS });
}

export function useAvailability(type: UnitType, date: IsoDate | null) {
  return useLiveQuery({
    queryKey: queryKeys.availability(type, date ?? ""),
    queryFn: () => getAvailability(type, date ?? ""),
    enabled: date !== null,
    refetchInterval: LIVE_REFETCH_MS,
  });
}

export function useBooking(id: string | null, code: string | null) {
  return useLiveQuery({
    queryKey: queryKeys.booking(id ?? ""),
    queryFn: () => getBooking(id ?? "", code ?? ""),
    enabled: Boolean(id && code),
    refetchInterval: LIVE_REFETCH_MS,
  });
}

/** Latest status of every booking saved on this device. */
export function useSavedBookings(saved: SavedBooking[]) {
  return useQueries({
    queries: saved.map((entry) => ({
      queryKey: queryKeys.booking(entry.id),
      queryFn: () => getBooking(entry.id, entry.code),
      refetchInterval: LIVE_REFETCH_MS,
      retry: (failures: number, error: Error) => !(error instanceof ApiError && error.status === 404) && failures < 2,
    })),
  });
}

/** "Find a booking" results; runs once a valid phone and code are submitted. */
export function useBookingLookup(query: { phone: string; code: string } | null) {
  return useQuery({
    queryKey: queryKeys.bookingLookup(query?.phone ?? "", query?.code ?? ""),
    queryFn: () => lookupBookings(query?.phone ?? "", query?.code ?? ""),
    enabled: query !== null,
    refetchInterval: LIVE_REFETCH_MS,
  });
}

export const usePublicSettings = () => useLiveQuery({ queryKey: queryKeys.publicSettings, queryFn: getPublicSettings, staleTime: 60_000 });
export const useMembershipPlans = () => useLiveQuery({ queryKey: queryKeys.membership, queryFn: getMembershipPlans, staleTime: 60_000 });
export const useOffers = () => useLiveQuery({ queryKey: queryKeys.offers, queryFn: getOffers, staleTime: 60_000 });

/**
 * useQuery that reports "loading" until hydration is done. Sections hydrate at
 * different times, so one may find data in the cache that another section
 * fetched first; showing it during hydration would not match the server HTML.
 */
function useLiveQuery<T>(options: UseQueryOptions<T, Error, T, QueryKey>): UseQueryResult<T> {
  const query = useQuery(options);
  const hydrated = useHydrated();
  if (hydrated || query.data === undefined) return query;
  return { ...query, data: undefined, status: "pending", isPending: true, isLoading: true, isSuccess: false, isError: false, error: null } as unknown as UseQueryResult<T>;
}
