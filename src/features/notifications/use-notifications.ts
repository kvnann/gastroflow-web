import {
  endpoints,
  type NotificationPage,
  type NotificationPreferences,
} from '@kvnann/gastroflow-contracts';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

/** How many notifications the bell lists. */
export const inboxSize = 20;

export function notificationsQuery(businessId: string) {
  return queryOptions({
    queryKey: [businessId, 'notifications', { unreadOnly: false }],
    queryFn: () =>
      api.call(endpoints.notifications.list, {
        params: { businessId },
        query: { limit: inboxSize },
      }),
  });
}

export function unreadCountQuery(businessId: string) {
  return queryOptions({
    queryKey: [businessId, 'notifications', 'unread-count'],
    queryFn: () => api.call(endpoints.notifications.unreadCount, { params: { businessId } }),
  });
}

/** Marks one notification, or all, as read; the bell updates at once and rolls back on failure. */
export function useMarkRead(businessId: string) {
  const queryClient = useQueryClient();
  const listKey = notificationsQuery(businessId).queryKey;
  const countKey = unreadCountQuery(businessId).queryKey;
  return useMutation({
    mutationFn: (body: { ids: string[] } | { all: true }) =>
      api.call(endpoints.notifications.markRead, { params: { businessId }, body }),
    onMutate: async (body) => {
      await queryClient.cancelQueries({ queryKey: [businessId, 'notifications'] });
      const list = queryClient.getQueryData<NotificationPage>(listKey);
      const count = queryClient.getQueryData<{ count: number }>(countKey);
      const readAt = new Date().toISOString();
      const marks = (item: { id: string; readAt: string | null }): boolean =>
        item.readAt === null && ('all' in body || body.ids.includes(item.id));
      if (list) {
        queryClient.setQueryData<NotificationPage>(listKey, {
          ...list,
          items: list.items.map((item) => (marks(item) ? { ...item, readAt } : item)),
        });
      }
      if (count) {
        const newlyRead = list ? list.items.filter(marks).length : 0;
        queryClient.setQueryData(countKey, {
          count: 'all' in body ? 0 : Math.max(0, count.count - newlyRead),
        });
      }
      return { list, count };
    },
    onError: (_error, _body, previous) => {
      if (previous?.list) queryClient.setQueryData(listKey, previous.list);
      if (previous?.count) queryClient.setQueryData(countKey, previous.count);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: [businessId, 'notifications'] }),
  });
}

export const preferencesQuery = queryOptions({
  queryKey: ['me', 'notification-preferences'],
  queryFn: () => api.call(endpoints.notifications.getPreferences),
});

export function useSavePreferences() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: NotificationPreferences) =>
      api.call(endpoints.notifications.putPreferences, { body }),
    onSuccess: (saved) => {
      queryClient.setQueryData(preferencesQuery.queryKey, saved);
    },
  });
}
