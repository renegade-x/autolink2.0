import { NOTIFICATION_POLL_MS } from '@autolink/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { api } from '../../lib/api.js';
import { queryKeys } from '../../lib/queryKeys.js';

/**
 * The unread count for the bell, polled every 30 s. TanStack Query skips the
 * interval while the tab is hidden and refetches when it is shown again.
 * @param {boolean} enabled only for signed-in customers and dealers
 */
export function useUnreadCount(enabled) {
  return useQuery({
    queryKey: queryKeys.unreadCount,
    queryFn: async ({ signal }) => (await api.get('/notifications/unread-count', { signal })).count,
    enabled,
    refetchInterval: NOTIFICATION_POLL_MS,
    refetchIntervalInBackground: false,
  });
}

/**
 * One page of notifications, newest first.
 * @param {number} page
 * @param {number} pageSize
 * @param {{ enabled?: boolean }} [options]
 */
export function useNotifications(page, pageSize, { enabled = true } = {}) {
  return useQuery({
    queryKey: queryKeys.notificationList(page, pageSize),
    queryFn: ({ signal }) =>
      api.get(`/notifications?${new URLSearchParams({ page, pageSize })}`, { signal }),
    enabled,
    placeholderData: keepPreviousData,
  });
}

/** Read marks refresh the count and every list. */
function useNotificationWrite(mutationFn) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.notifications }),
  });
}

/** POST /notifications/:id/read */
export const useMarkRead = () =>
  useNotificationWrite((id) => api.post(`/notifications/${id}/read`));

/** POST /notifications/read-all */
export const useMarkAllRead = () => useNotificationWrite(() => api.post('/notifications/read-all'));
