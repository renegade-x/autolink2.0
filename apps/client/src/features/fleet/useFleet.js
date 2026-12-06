/**
 * Dealer listings: fleet pages, one car for the edit form, the feature catalogue,
 * and every write. Writes refresh the car and the fleet pages.
 */
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '../../lib/api.js';
import { queryKeys } from '../../lib/queryKeys.js';

const ONE_HOUR = 60 * 60 * 1000;

/** @param {{ page: number, pageSize: number, status?: string }} params */
export function useFleet(params) {
  return useQuery({
    queryKey: queryKeys.fleet(params),
    queryFn: ({ signal }) => {
      const search = new URLSearchParams(
        Object.entries(params).filter(([, value]) => value !== undefined && value !== ''),
      );
      return api.get(`/dealer/vehicles?${search}`, { signal });
    },
    placeholderData: keepPreviousData,
  });
}

/** @param {string | undefined} id */
export function useDealerVehicle(id) {
  return useQuery({
    queryKey: queryKeys.vehicle(id),
    queryFn: async ({ signal }) => (await api.get(`/dealer/vehicles/${id}`, { signal })).vehicle,
    enabled: Boolean(id),
  });
}

/** The catalogue rarely changes. */
export function useFeatures() {
  return useQuery({
    queryKey: queryKeys.features,
    queryFn: async ({ signal }) => (await api.get('/features', { signal })).items,
    staleTime: ONE_HOUR,
  });
}

/** A write that returns `{ vehicle }`: store it and mark fleet pages stale. */
function useVehicleWrite(request) {
  const storeVehicle = useStoreVehicle();
  return useMutation({
    mutationFn: request,
    onSuccess: ({ vehicle }) => storeVehicle(vehicle),
  });
}

export const useCreateVehicle = () =>
  useVehicleWrite((input) => api.post('/dealer/vehicles', input));

export const useUpdateVehicle = (id) =>
  useVehicleWrite((patch) => api.patch(`/dealer/vehicles/${id}`, patch));

export const useSetVehicleFeatures = (id) =>
  useVehicleWrite((featureIds) => api.put(`/dealer/vehicles/${id}/features`, { featureIds }));

export const useSetVehicleRules = (id) =>
  useVehicleWrite((rules) => api.put(`/dealer/vehicles/${id}/rules`, { rules }));

export const usePublishVehicle = (id) =>
  useVehicleWrite(() => api.post(`/dealer/vehicles/${id}/publish`));

/** For row actions, where the car id comes with each call. */
export const useChangeVehicleStatus = () =>
  useVehicleWrite(({ id, status }) => api.patch(`/dealer/vehicles/${id}/status`, { status }));

export const useDuplicateVehicle = () =>
  useVehicleWrite((id) => api.post(`/dealer/vehicles/${id}/duplicate`));

/** New order of every photo; the first is the cover. */
export const useReorderPhotos = (id) =>
  useVehicleWrite((imageIds) => api.patch(`/dealer/vehicles/${id}/images/order`, { imageIds }));

export const useSetCoverPhoto = (id) =>
  useVehicleWrite((imageId) => api.patch(`/dealer/vehicles/${id}/images/${imageId}/cover`));

export const useDeletePhoto = (id) =>
  useVehicleWrite((imageId) => api.delete(`/dealer/vehicles/${id}/images/${imageId}`));

/** Stores the car an upload returned, the same way every other write does. */
export function useStoreVehicle() {
  const queryClient = useQueryClient();
  return (vehicle) => {
    queryClient.setQueryData(queryKeys.vehicle(vehicle.id), vehicle);
    queryClient.invalidateQueries({ queryKey: queryKeys.fleet() });
  };
}
