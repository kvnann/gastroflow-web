import {
  endpoints,
  type Contract,
  type CreateContractRequest,
  type PutPayOverrideRequest,
} from '@kvnann/gastroflow-contracts';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

/** The member's contracts, newest first as the API returns them; voided contracts are never included. */
export function contractsQuery(businessId: string, memberId: string) {
  return queryOptions({
    queryKey: [businessId, 'contracts', memberId],
    queryFn: () => api.call(endpoints.contracts.list, { params: { businessId, memberId } }),
  });
}

export function payOverrideQuery(businessId: string, memberId: string, storeId: string) {
  return queryOptions({
    queryKey: [businessId, 'pay-override', memberId, storeId],
    queryFn: () =>
      api.call(endpoints.payOverrides.get, { params: { businessId, memberId, storeId } }),
  });
}

export function useCreateContract(businessId: string, memberId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateContractRequest): Promise<Contract> =>
      api.call(endpoints.contracts.create, { params: { businessId, memberId }, body }),
    onSuccess: async () => {
      // A new version ends the previous one, so the whole list changes.
      await queryClient.invalidateQueries({
        queryKey: contractsQuery(businessId, memberId).queryKey,
      });
    },
  });
}

export function useSavePayOverride(businessId: string, memberId: string, storeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: PutPayOverrideRequest) =>
      api.call(endpoints.payOverrides.put, { params: { businessId, memberId, storeId }, body }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: payOverrideQuery(businessId, memberId, storeId).queryKey,
      });
    },
  });
}
