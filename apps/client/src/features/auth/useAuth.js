/**
 * Session hooks. The current user lives in the TanStack Query cache under
 * queryKeys.me; no other global store (ARCHITECTURE 10).
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';

import { useToast } from '../../components/ui/index.js';
import { api } from '../../lib/api.js';
import { queryKeys } from '../../lib/queryKeys.js';

/** @typedef {{ id: string, email: string, fullName: string, phone: string | null,
 *   avatarUrl: string | null, role: 'customer' | 'dealer' | 'admin', status: string }} User */

/**
 * @returns {{ user: User | null, isLoading: boolean, isError: boolean, refetch: Function,
 *   signedOut: boolean }} signedOut: no user because they just logged out here
 */
export function useMe() {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: queryKeys.me,
    queryFn: async ({ signal }) => (await api.get('/auth/me', { signal })).user,
  });
  return {
    user: query.data ?? null,
    isLoading: query.isPending,
    isError: query.isError,
    refetch: query.refetch,
    signedOut: queryClient.getQueryData(queryKeys.signedOut) === true,
  };
}

/**
 * Stores the signed-in user (null = logged out) and drops anything cached for the
 * previous one. The signedOut mark is set before the user so guards see both at once.
 */
function useSetSession() {
  const queryClient = useQueryClient();
  return (user) => {
    queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== queryKeys.me[0] });
    queryClient.setQueryData(queryKeys.signedOut, user === null);
    queryClient.setQueryData(queryKeys.me, user);
  };
}

export function useLogin() {
  const setSession = useSetSession();
  return useMutation({
    mutationFn: (input) => api.post('/auth/login', input),
    onSuccess: ({ user }) => setSession(user),
  });
}

export function useSignup() {
  const setSession = useSetSession();
  return useMutation({
    mutationFn: (input) => api.post('/auth/signup', input),
    onSuccess: ({ user }) => setSession(user),
  });
}

/** Signs out and goes home; guards on the current page send a signed-out user home too. */
export function useLogout() {
  const setSession = useSetSession();
  const navigate = useNavigate();
  const toast = useToast();
  return useMutation({
    mutationFn: () => api.post('/auth/logout'),
    onSuccess: () => {
      setSession(null);
      toast.info('You are signed out.');
      navigate('/', { replace: true });
    },
    onError: () => toast.error('We could not sign you out. Please try again.'),
  });
}
