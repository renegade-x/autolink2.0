/**
 * The public car query, shared by the car page and the route loader that starts it
 * early. Kept tiny on purpose: the router (main bundle) imports it.
 */
import { api } from '../../lib/api.js';
import { queryKeys } from '../../lib/queryKeys.js';

/** @param {string} id */
export const vehicleQuery = (id) => ({
  queryKey: queryKeys.publicVehicle(id),
  queryFn: async ({ signal }) => (await api.get(`/vehicles/${id}`, { signal })).vehicle,
});
