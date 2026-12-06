import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRef } from 'react';

import { api, isApiError } from '../../lib/api.js';
import { queryKeys } from '../../lib/queryKeys.js';

/**
 * One idempotency key per booking attempt (ARCHITECTURE 9.1). The key is kept
 * while the outcome is unknown (network failure, 5xx), so a retry cannot book
 * twice; a definite answer from the API ends the attempt and the next submit
 * gets a new key.
 */
export function useIdempotencyKey() {
  const key = useRef(null);
  return {
    current: () => {
      key.current ??= crypto.randomUUID();
      return key.current;
    },
    settle: (error) => {
      const definite = !error || (isApiError(error) && error.status >= 400 && error.status < 500);
      if (definite) key.current = null;
    },
  };
}

/**
 * POST /bookings. Success or a 409 refetches the car's availability (and on a
 * 409 the quotes) so every page shows the days as taken.
 */
export function useCreateBooking() {
  const queryClient = useQueryClient();
  const attempt = useIdempotencyKey();
  return useMutation({
    mutationFn: (body) =>
      api.post('/bookings', body, { headers: { 'Idempotency-Key': attempt.current() } }),
    onSettled: (_data, error) => attempt.settle(error),
    onSuccess: (_data, body) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.bookings, exact: true });
      queryClient.invalidateQueries({ queryKey: ['vehicles', body.vehicleId] });
      queryClient.invalidateQueries({ queryKey: ['vehicles', 'search'] });
    },
    onError: (error, body) => {
      if (isApiError(error) && error.status === 409) {
        queryClient.invalidateQueries({ queryKey: ['vehicles', body.vehicleId] });
        queryClient.invalidateQueries({ queryKey: ['quote'] });
      }
    },
  });
}

/** GET /bookings/:id (with its events). @param {string} id */
export function useBooking(id) {
  return useQuery({
    queryKey: queryKeys.booking(id),
    queryFn: async ({ signal }) => (await api.get(`/bookings/${id}`, { signal })).booking,
  });
}

/** GET /bookings/:id/receipt @param {string} id */
export function useReceipt(id) {
  return useQuery({
    queryKey: queryKeys.receipt(id),
    queryFn: async ({ signal }) => (await api.get(`/bookings/${id}/receipt`, { signal })).receipt,
  });
}
