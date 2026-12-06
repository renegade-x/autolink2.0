/**
 * The signed-in dealer's dealership: profile, logo and default terms and rules.
 */
import { ROLES } from '@autolink/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '../../lib/api.js';
import { queryKeys } from '../../lib/queryKeys.js';
import { useMe } from '../auth/useAuth.js';

/** @returns {import('@tanstack/react-query').UseQueryResult<Record<string, any>>} */
export function useMyDealership() {
  const { user } = useMe();
  return useQuery({
    queryKey: queryKeys.dealership,
    queryFn: async ({ signal }) => (await api.get('/dealer/dealership', { signal })).dealership,
    enabled: user?.role === ROLES.DEALER,
  });
}

/** Each write returns the whole dealership; keep the cache in step with it. */
function useDealershipWrite(request) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: request,
    onSuccess: ({ dealership }) => queryClient.setQueryData(queryKeys.dealership, dealership),
  });
}

export const useSaveDealership = () =>
  useDealershipWrite((input) => api.put('/dealer/dealership', input));

export function useUploadLogo() {
  return useDealershipWrite((file) => {
    const body = new FormData();
    body.append('logo', file);
    return api.post('/dealer/dealership/logo', body);
  });
}

export function useSaveDefaults() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input) => api.put('/dealer/dealership/defaults', input),
    onSuccess: ({ defaults }) =>
      queryClient.setQueryData(queryKeys.dealership, (current) =>
        current ? { ...current, defaults } : current,
      ),
  });
}
