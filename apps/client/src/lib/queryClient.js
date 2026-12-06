import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query';

import { isApiError } from './api.js';
import { queryKeys } from './queryKeys.js';

const STALE_MS = 30_000;
const QUERY_RETRIES = 2;

/** Client errors (4xx) will not change on retry; network and 5xx errors might. */
const shouldRetry = (failureCount, error) =>
  failureCount < QUERY_RETRIES && !(isApiError(error) && error.status >= 400 && error.status < 500);

/**
 * TanStack Query defaults from ARCHITECTURE 10. Any 401 means the session is
 * gone (expired, suspended, signed out elsewhere): the cached user is cleared,
 * and the route guards send the visitor to /login.
 */
export function createQueryClient() {
  const onError = (error) => {
    if (isApiError(error) && error.status === 401) client.setQueryData(queryKeys.me, null);
  };
  const client = new QueryClient({
    queryCache: new QueryCache({ onError }),
    mutationCache: new MutationCache({ onError }),
    defaultOptions: {
      queries: { staleTime: STALE_MS, retry: shouldRetry, refetchOnWindowFocus: true },
      mutations: { retry: 0 },
    },
  });
  return client;
}
