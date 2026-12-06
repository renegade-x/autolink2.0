import { useQuery } from '@tanstack/react-query';

import { api } from '../../lib/api.js';
import { queryKeys } from '../../lib/queryKeys.js';

/** A dealership's public profile with trust stats. @param {string} id */
export function usePublicDealership(id) {
  return useQuery({
    queryKey: queryKeys.publicDealership(id),
    queryFn: async ({ signal }) => (await api.get(`/dealerships/${id}`, { signal })).dealership,
  });
}

/** A dealership's live cars, as search cards. @param {string} id */
export function useDealershipFleet(id) {
  return useQuery({
    queryKey: queryKeys.dealershipFleet(id),
    queryFn: ({ signal }) => api.get(`/dealerships/${id}/vehicles`, { signal }),
  });
}
