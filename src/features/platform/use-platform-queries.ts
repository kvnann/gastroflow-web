import {
  endpoints,
  type PlatformBusinessListQuery,
  type SuspendBusinessRequest,
} from '@kvnann/gastroflow-contracts';
import { infiniteQueryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

export const platformPageSize = 25;

const platformKey = ['platform', 'businesses'] as const;

/** Businesses for platform staff, a page per cursor; the search text is part of the key. */
export function platformBusinessesQuery(search: string) {
  return infiniteQueryOptions({
    queryKey: [...platformKey, search],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => {
      const query: PlatformBusinessListQuery = { limit: platformPageSize };
      if (search) query.query = search;
      if (pageParam) query.cursor = pageParam;
      return api.call(endpoints.platform.businesses, { query });
    },
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
}

export function useSuspendBusiness() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ businessId, body }: { businessId: string; body: SuspendBusinessRequest }) =>
      api.call(endpoints.platform.suspend, { params: { businessId }, body }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: platformKey }),
  });
}

export function useUnsuspendBusiness() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (businessId: string) =>
      api.call(endpoints.platform.unsuspend, { params: { businessId } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: platformKey }),
  });
}
