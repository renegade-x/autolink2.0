import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { API_BASE, api } from '../../lib/api.js';
import { queryKeys } from '../../lib/queryKeys.js';

const range = (from, to) => new URLSearchParams({ from, to });

/** GET /dealer/overview: stat cards, today's agenda and alerts. */
export function useDealerOverview() {
  return useQuery({
    queryKey: queryKeys.dealerOverview,
    queryFn: ({ signal }) => api.get('/dealer/overview', { signal }),
  });
}

/** GET /dealer/calendar for [from, to] (at most 62 days). */
export function useFleetCalendar(from, to) {
  return useQuery({
    queryKey: queryKeys.fleetCalendar(from, to),
    queryFn: ({ signal }) => api.get(`/dealer/calendar?${range(from, to)}`, { signal }),
    placeholderData: keepPreviousData,
  });
}

/** GET /dealer/earnings for [from, to], by month. */
export function useEarnings(from, to, { enabled = true } = {}) {
  return useQuery({
    queryKey: queryKeys.earnings(from, to),
    queryFn: ({ signal }) => api.get(`/dealer/earnings?${range(from, to)}`, { signal }),
    placeholderData: keepPreviousData,
    enabled,
  });
}

/** Where the browser downloads the earnings CSV (same-origin, session cookie). */
export const earningsCsvUrl = (from, to) => `${API_BASE}/dealer/earnings.csv?${range(from, to)}`;

/** GET /dealer/vehicles/:id/blocks: current and future blackouts. */
export function useVehicleBlocks(vehicleId) {
  return useQuery({
    queryKey: queryKeys.vehicleBlocks(vehicleId),
    queryFn: async ({ signal }) =>
      (await api.get(`/dealer/vehicles/${vehicleId}/blocks`, { signal })).items,
  });
}

/** Blackouts change the calendar, the overview and the car's public free days. */
function useInvalidateBlocks() {
  const queryClient = useQueryClient();
  return (vehicleId) => {
    queryClient.invalidateQueries({ queryKey: ['dealer'] });
    queryClient.invalidateQueries({ queryKey: ['vehicles', vehicleId] });
  };
}

/** POST /dealer/vehicles/:id/blocks with { vehicleId, startDate, endDate, reason }. */
export function useCreateBlock() {
  const invalidate = useInvalidateBlocks();
  return useMutation({
    mutationFn: ({ vehicleId, ...body }) => api.post(`/dealer/vehicles/${vehicleId}/blocks`, body),
    onSuccess: (_data, { vehicleId }) => invalidate(vehicleId),
  });
}

/** DELETE /dealer/vehicles/:id/blocks/:blockId */
export function useDeleteBlock() {
  const invalidate = useInvalidateBlocks();
  return useMutation({
    mutationFn: ({ vehicleId, blockId }) =>
      api.delete(`/dealer/vehicles/${vehicleId}/blocks/${blockId}`),
    onSuccess: (_data, { vehicleId }) => invalidate(vehicleId),
  });
}
