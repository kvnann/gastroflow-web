import {
  endpoints,
  type AvailabilityRequest,
  type AvailabilityRequestStatus,
  type CreateAvailabilityRequest,
  type SubmitAvailabilityRequest,
  type UpdateAvailabilityRequest,
} from '@kvnann/gastroflow-contracts';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

export function availabilityRequestsQuery(
  businessId: string,
  storeId: string,
  status: AvailabilityRequestStatus | undefined,
) {
  return queryOptions({
    queryKey: [businessId, storeId, 'availability-requests', { status }],
    queryFn: () =>
      api.call(endpoints.availabilityRequests.list, {
        params: { businessId, storeId },
        query: status ? { status } : {},
      }),
  });
}

export function availabilityOverviewQuery(businessId: string, storeId: string, requestId: string) {
  return queryOptions({
    queryKey: [businessId, storeId, 'availability-requests', requestId],
    queryFn: () =>
      api.call(endpoints.availabilityRequests.get, { params: { businessId, storeId, requestId } }),
  });
}

/** The requests of every store the member belongs to, each with the member's own answer. */
export function myAvailabilityRequestsQuery(businessId: string) {
  return queryOptions({
    queryKey: [businessId, 'me', 'availability-requests'],
    queryFn: () => api.call(endpoints.me.availabilityRequests, { params: { businessId } }),
  });
}

function useRefresh(businessId: string, storeId: string) {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: [businessId, storeId, 'availability-requests'] }),
      queryClient.invalidateQueries({ queryKey: [businessId, 'me', 'availability-requests'] }),
    ]);
}

export function useAvailabilityRequestMutations(businessId: string, storeId: string) {
  const refresh = useRefresh(businessId, storeId);
  const create = useMutation({
    mutationFn: (body: CreateAvailabilityRequest) =>
      api.call(endpoints.availabilityRequests.create, { params: { businessId, storeId }, body }),
    onSuccess: refresh,
  });
  const update = useMutation({
    mutationFn: ({
      request,
      body,
    }: {
      request: AvailabilityRequest;
      body: UpdateAvailabilityRequest;
    }) =>
      api.call(endpoints.availabilityRequests.update, {
        params: { businessId, storeId, requestId: request.id },
        body,
      }),
    onSettled: refresh,
  });
  const close = useMutation({
    mutationFn: (request: AvailabilityRequest) =>
      api.call(endpoints.availabilityRequests.close, {
        params: { businessId, storeId, requestId: request.id },
        body: { version: request.version },
      }),
    onSettled: refresh,
  });
  return { create, update, close };
}

export function useSubmitAvailability(businessId: string, storeId: string, requestId: string) {
  const refresh = useRefresh(businessId, storeId);
  return useMutation({
    mutationFn: (body: SubmitAvailabilityRequest) =>
      api.call(endpoints.me.submitAvailability, {
        params: { businessId, storeId, requestId },
        body,
      }),
    onSuccess: refresh,
  });
}
