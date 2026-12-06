import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '../../lib/api.js';
import { queryKeys } from '../../lib/queryKeys.js';

/** Reviews shown per "Show more" on the car and dealership pages. */
export const REVIEWS_PAGE_SIZE = 5;

const nextPage = (last) => (last.page * last.pageSize < last.total ? last.page + 1 : undefined);

/**
 * Reviews loaded a page at a time ("Show more"), newest first.
 * @param {readonly unknown[]} queryKey
 * @param {string} path e.g. /vehicles/:id/reviews
 * @param {boolean} [enabled]
 */
function useReviewPages(queryKey, path, enabled = true) {
  return useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam, signal }) => {
      const search = new URLSearchParams({
        page: String(pageParam),
        pageSize: String(REVIEWS_PAGE_SIZE),
      });
      return api.get(`${path}?${search}`, { signal });
    },
    enabled,
    initialPageParam: 1,
    getNextPageParam: nextPage,
  });
}

/**
 * A car's reviews; off when the car has none, so nothing is fetched for nothing.
 * @param {string} vehicleId
 * @param {boolean} [enabled]
 */
export const useVehicleReviews = (vehicleId, enabled = true) =>
  useReviewPages(queryKeys.vehicleReviews(vehicleId), `/vehicles/${vehicleId}/reviews`, enabled);

/** A dealership's reviews; the first page carries the rating summary. @param {string} id */
export const useDealershipReviews = (id) =>
  useReviewPages(queryKeys.dealershipReviews(id), `/dealerships/${id}/reviews`);

/**
 * The signed-in dealer's reviews, one page at a time with filters.
 * @param {{ vehicleId?: string, rating?: string, page: number, pageSize: number }} params
 */
export function useDealerReviews(params) {
  const search = new URLSearchParams(
    Object.entries(params)
      .filter(([, value]) => value)
      .map(([key, value]) => [key, String(value)]),
  );
  return useQuery({
    queryKey: queryKeys.dealerReviews(params),
    queryFn: ({ signal }) => api.get(`/dealer/reviews?${search}`, { signal }),
    placeholderData: (previous) => previous,
  });
}

/** Leaves a review on a completed booking, then refreshes the booking. @param {string} bookingId */
export function useCreateReview(bookingId) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (values) => api.post(`/bookings/${bookingId}/review`, values),
    onSuccess: ({ review }) => {
      queryClient.setQueryData(queryKeys.booking(bookingId), (booking) =>
        booking ? { ...booking, review } : booking,
      );
      queryClient.invalidateQueries({ queryKey: queryKeys.booking(bookingId) });
    },
  });
}

/** The dealer's reply (new or edited); refreshes the dealer's lists. */
export function useReplyToReview() {
  const queryClient = useQueryClient();
  return useMutation({
    /** @param {{ reviewId: string, reply: string }} input */
    mutationFn: ({ reviewId, reply }) => api.post(`/reviews/${reviewId}/reply`, { reply }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.dealerReviews() }),
  });
}
