import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '../../lib/api.js';
import { queryKeys } from '../../lib/queryKeys.js';

/** GET /bookings/:id (with its events), for its customer or dealer. @param {string} id */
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

/** My Bookings: one tab, one page. */
export function useMyBookings(tab, page) {
  return useQuery({
    queryKey: queryKeys.myBookings(tab, page),
    queryFn: ({ signal }) =>
      api.get(`/bookings?${new URLSearchParams({ tab, page: String(page) })}`, { signal }),
    placeholderData: keepPreviousData,
  });
}

/** The dealer's pending requests, oldest (closest to expiry) first. */
export function useDealerRequests() {
  return useQuery({
    queryKey: queryKeys.dealerRequests,
    queryFn: async ({ signal }) => (await api.get('/dealer/requests', { signal })).items,
  });
}

/** The dealer's bookings table. @param {Record<string, string | number>} params */
export function useDealerBookings(params) {
  const query = new URLSearchParams(
    Object.entries(params).filter(([, value]) => value !== undefined && value !== ''),
  );
  return useQuery({
    queryKey: queryKeys.dealerBookings(Object.fromEntries(query)),
    queryFn: ({ signal }) => api.get(`/dealer/bookings?${query}`, { signal }),
    placeholderData: keepPreviousData,
  });
}

/**
 * POST /bookings/:id/status. The answer replaces the cached booking; lists,
 * receipts and the car's free days are refetched.
 */
export function useChangeBookingStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...change }) => api.post(`/bookings/${id}/status`, change),
    onSuccess: ({ booking }) => {
      queryClient.setQueryData(queryKeys.booking(booking.id), booking);
      queryClient.invalidateQueries({ queryKey: queryKeys.bookings });
      queryClient.invalidateQueries({ queryKey: ['dealer'] });
      queryClient.invalidateQueries({ queryKey: ['vehicles', booking.vehicle.id] });
    },
  });
}
