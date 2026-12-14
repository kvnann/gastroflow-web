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
    queryKey: [businessId, 'notifications', 'list'],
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

/** Marks one notification, or all, as read and refreshes the bell. */
export function useMarkRead(businessId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: { ids: string[] } | { all: true }) =>
      api.call(endpoints.notifications.markRead, { params: { businessId }, body }),
    onSuccess: (_, body) => {
      const readAt = new Date().toISOString();
      queryClient.setQueryData<NotificationPage>(notificationsQuery(businessId).queryKey, (page) =>
        page
          ? {
              ...page,
              items: page.items.map((item) =>
                'all' in body || body.ids.includes(item.id) ? { ...item, readAt } : item,
              ),
            }
          : page,
      );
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
