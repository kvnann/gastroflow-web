import { endpoints, type StaleGrant } from '@kvnann/gastroflow-contracts';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

export function permissionReviewQuery(businessId: string, storeId: string) {
  return queryOptions({
    queryKey: [businessId, 'permission-review', storeId],
    queryFn: () => api.call(endpoints.permissions.review, { params: { businessId, storeId } }),
  });
}

/** Lowers a stale grant to what its giver holds now; the other sections of the member stay untouched. */
export function useRevokeStaleGrant(businessId: string, storeId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (stale: StaleGrant) =>
      api.call(endpoints.permissions.putForMember, {
        params: { businessId, storeId, memberId: stale.targetMemberId },
        body: {
          grants: [
            {
              section: stale.section,
              level: stale.granterGrant.level,
              canGrant: stale.granterGrant.canGrant,
            },
          ],
        },
      }),
    onSuccess: (_saved, stale) =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: permissionReviewQuery(businessId, storeId).queryKey,
        }),
        queryClient.invalidateQueries({
          queryKey: [businessId, 'member-permissions', stale.targetMemberId],
        }),
      ]),
  });
}
