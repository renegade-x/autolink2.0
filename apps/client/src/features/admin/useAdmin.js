/**
 * Admin panel data (PRD 3): user and listing lists, suspend or reactivate, remove.
 */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '../../lib/api.js';
import { queryKeys } from '../../lib/queryKeys.js';

/** Drops empty filters, so the key and the URL only carry what is set. */
const cleanParams = (params) =>
  Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== undefined && value !== ''),
  );

function useAdminList(path, key, params) {
  const clean = cleanParams(params);
  return useQuery({
    queryKey: key(clean),
    queryFn: ({ signal }) => api.get(`${path}?${new URLSearchParams(clean)}`, { signal }),
    placeholderData: keepPreviousData,
  });
}

/** @param {{ q?: string, role?: string, status?: string, page?: number, pageSize?: number }} params */
export const useAdminUsers = (params) => useAdminList('/admin/users', queryKeys.adminUsers, params);

/** @param {{ q?: string, status?: string, page?: number, pageSize?: number }} params */
export const useAdminVehicles = (params) =>
  useAdminList('/admin/vehicles', queryKeys.adminVehicles, params);

/** PATCH /admin/users/:id/status; every admin list and count refreshes. */
export function useSetUserStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }) => api.patch(`/admin/users/${id}/status`, { status }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.admin }),
  });
}

/** PATCH /admin/vehicles/:id/remove; admin lists and the public catalogue refresh. */
export function useRemoveVehicle() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id) => api.patch(`/admin/vehicles/${id}/remove`),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.admin }),
        queryClient.invalidateQueries({ queryKey: ['vehicles'] }),
      ]),
  });
}
