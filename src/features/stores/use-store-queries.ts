import {
  endpoints,
  type CreateStoreRequest,
  type UpdateStoreRequest,
} from '@kvnann/gastroflow-contracts';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { membershipsQuery } from '@/features/context/use-memberships';
import { api } from '@/lib/api';

export function storesQuery(businessId: string) {
  return queryOptions({
    queryKey: [businessId, 'stores'],
    queryFn: () => api.call(endpoints.stores.list, { params: { businessId } }),
  });
}

export function storeQuery(businessId: string, storeId: string) {
  return queryOptions({
    queryKey: [businessId, 'stores', storeId],
    queryFn: () => api.call(endpoints.stores.get, { params: { businessId, storeId } }),
  });
}

/** Store changes also alter the memberships the switcher and landing are built from. */
function useRefreshStores(businessId: string) {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: [businessId, 'stores'] }),
      queryClient.invalidateQueries({ queryKey: membershipsQuery.queryKey }),
    ]);
}

export function useCreateStore(businessId: string) {
  const refresh = useRefreshStores(businessId);
  return useMutation({
    mutationFn: (body: CreateStoreRequest) =>
      api.call(endpoints.stores.create, { params: { businessId }, body }),
    onSuccess: refresh,
  });
}

export function useUpdateStore(businessId: string, storeId: string) {
  const refresh = useRefreshStores(businessId);
  return useMutation({
    mutationFn: (body: UpdateStoreRequest) =>
      api.call(endpoints.stores.update, { params: { businessId, storeId }, body }),
    onSuccess: refresh,
  });
}

export function useArchiveStore(businessId: string) {
  const refresh = useRefreshStores(businessId);
  return useMutation({
    mutationFn: (storeId: string) =>
      api.call(endpoints.stores.archive, { params: { businessId, storeId } }),
    onSuccess: refresh,
  });
}
