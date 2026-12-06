import { useQuery } from '@tanstack/react-query';

import { api } from '../../lib/api.js';
import { queryKeys } from '../../lib/queryKeys.js';
import { COMPARE_MIN } from './CompareContext.jsx';

/**
 * The cars in a compare link, in link order: `{ vehicles, missing }`. Off below
 * two ids, since the API would refuse them.
 * @param {string[]} ids
 */
export function useCompareVehicles(ids) {
  return useQuery({
    queryKey: queryKeys.compare(ids),
    queryFn: ({ signal }) =>
      api.get(`/vehicles/compare?${new URLSearchParams({ ids: ids.join(',') })}`, { signal }),
    enabled: ids.length >= COMPARE_MIN,
  });
}
