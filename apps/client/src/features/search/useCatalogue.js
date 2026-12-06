/**
 * Reads of the public catalogue: search pages, one car, its booked days,
 * similar cars and live quotes (ARCHITECTURE 8.1, 9.1).
 */
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';

import { api } from '../../lib/api.js';
import { queryKeys } from '../../lib/queryKeys.js';
import { useDebouncedValue } from '../../lib/useDebouncedValue.js';
import { searchToParams } from './searchParams.js';

const QUOTE_DEBOUNCE_MS = 300;

/** @param {import('./searchParams.js').SearchState} state */
export function useVehicleSearch(state) {
  const query = searchToParams(state).toString();
  return useQuery({
    queryKey: queryKeys.search(query),
    queryFn: ({ signal }) => api.get(`/vehicles?${query}`, { signal }),
    placeholderData: keepPreviousData,
  });
}

const vehicleQuery = (id) => ({
  queryKey: queryKeys.publicVehicle(id),
  queryFn: async ({ signal }) => (await api.get(`/vehicles/${id}`, { signal })).vehicle,
});

/** @param {string} id */
export function usePublicVehicle(id) {
  return useQuery(vehicleQuery(id));
}

/** Loads a car's page data ahead of a click (ARCHITECTURE 10: prefetch on hover/focus). */
export function usePrefetchVehicle() {
  const client = useQueryClient();
  return useCallback((id) => client.prefetchQuery(vehicleQuery(id)), [client]);
}

/**
 * Booked and blocked days in a window.
 * @param {string} id
 * @param {{ from: string, to: string }} window
 */
export function useVehicleAvailability(id, { from, to }) {
  return useQuery({
    queryKey: queryKeys.availability(id, from, to),
    queryFn: ({ signal }) =>
      api.get(`/vehicles/${id}/availability?${new URLSearchParams({ from, to })}`, { signal }),
  });
}

/** @param {string} id */
export function useSimilarVehicles(id) {
  return useQuery({
    queryKey: queryKeys.similar(id),
    queryFn: async ({ signal }) => (await api.get(`/vehicles/${id}/similar`, { signal })).items,
  });
}

/**
 * The server's price and availability for a trip, refreshed 300 ms after the
 * choice settles. Disabled until both dates are picked.
 * @param {{ vehicleId: string, from?: string, to?: string, withDriver: boolean }} trip
 */
export function useQuote(trip) {
  // A string, so a new but equal object each render does not restart the timer.
  const settledKey = useDebouncedValue(JSON.stringify(trip), QUOTE_DEBOUNCE_MS);
  const settled = useMemo(() => JSON.parse(settledKey), [settledKey]);
  const ready = Boolean(settled.from && settled.to);
  return useQuery({
    queryKey: queryKeys.quote(settled),
    queryFn: ({ signal }) => api.post('/quotes', settled, { signal }),
    enabled: ready,
    placeholderData: keepPreviousData,
    retry: false,
  });
}
