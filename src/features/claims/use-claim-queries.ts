import { endpoints, type ShiftClaim } from '@kvnann/gastroflow-contracts';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

export type ClaimStatus = ShiftClaim['status'];

export function claimsQuery(businessId: string, storeId: string, status: ClaimStatus) {
  return queryOptions({
    queryKey: [businessId, storeId, 'shift-claims', { status }],
    queryFn: () =>
      api.call(endpoints.shiftClaims.list, { params: { businessId, storeId }, query: { status } }),
  });
}

/** Approve and reject; both leave the claim list and everything the decision changes stale. */
export function useClaimDecisions(businessId: string, storeId: string) {
  const queryClient = useQueryClient();
  const settle = (claimId: string, failed: boolean): void => {
    if (!failed) {
      // The decided claim leaves the pending list at once; the refetch below confirms it.
      queryClient.setQueryData<ShiftClaim[]>(
        claimsQuery(businessId, storeId, 'pending').queryKey,
        (claims) => claims?.filter((claim) => claim.id !== claimId),
      );
    }
    void queryClient.invalidateQueries({ queryKey: [businessId, storeId, 'shift-claims'] });
    void queryClient.invalidateQueries({ queryKey: [businessId, storeId, 'shifts'] });
    void queryClient.invalidateQueries({ queryKey: [businessId, storeId, 'open-shifts'] });
  };
  const approve = useMutation({
    mutationFn: (claimId: string) =>
      api.call(endpoints.shiftClaims.approve, { params: { businessId, storeId, claimId } }),
    onSuccess: (_, claimId) => {
      settle(claimId, false);
    },
    onError: (_, claimId) => {
      settle(claimId, true);
    },
  });
  const reject = useMutation({
    mutationFn: ({ claimId, reason }: { claimId: string; reason: string | null }) =>
      api.call(endpoints.shiftClaims.reject, {
        params: { businessId, storeId, claimId },
        body: { reason },
      }),
    onSuccess: (_, { claimId }) => {
      settle(claimId, false);
    },
    onError: (_, { claimId }) => {
      settle(claimId, true);
    },
  });
  return { approve, reject };
}
