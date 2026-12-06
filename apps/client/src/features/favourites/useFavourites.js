import { ROLES } from '@autolink/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useToast } from '../../components/ui/index.js';
import { api, errorMessage } from '../../lib/api.js';
import { queryKeys } from '../../lib/queryKeys.js';
import { useMe } from '../auth/useAuth.js';

/** The signed-in customer's saved cars (cards, newest save first); off for everyone else. */
export function useFavourites() {
  const { user } = useMe();
  return useQuery({
    queryKey: queryKeys.favourites,
    queryFn: ({ signal }) => api.get('/favourites', { signal }),
    enabled: user?.role === ROLES.CUSTOMER,
  });
}

/** Ids of the saved cars, for hearts. */
export function useFavouriteIds() {
  const { data } = useFavourites();
  return new Set(data?.items.map((car) => car.id) ?? []);
}

/**
 * Saves or removes a car. The heart changes at once (optimistic); on failure it
 * goes back and a toast says so.
 */
export function useToggleFavourite() {
  const queryClient = useQueryClient();
  const toast = useToast();
  return useMutation({
    /** @param {{ car: Record<string, any>, save: boolean }} input */
    mutationFn: ({ car, save }) =>
      save ? api.put(`/favourites/${car.id}`) : api.delete(`/favourites/${car.id}`),
    onMutate: async ({ car, save }) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.favourites });
      const previous = queryClient.getQueryData(queryKeys.favourites);
      queryClient.setQueryData(queryKeys.favourites, (current = { items: [], total: 0 }) => {
        const others = current.items.filter((item) => item.id !== car.id);
        const items = save ? [car, ...others] : others;
        return { items, total: items.length };
      });
      return { previous };
    },
    onError: (error, { save }, context) => {
      queryClient.setQueryData(queryKeys.favourites, context?.previous);
      toast.error(
        save
          ? `We could not save this car. ${errorMessage(error)}`
          : `We could not remove this car. ${errorMessage(error)}`,
      );
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.favourites }),
  });
}
