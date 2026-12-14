import {
  endpoints,
  type Member,
  type MemberPermissions,
  type PutPermissionsRequest,
} from '@kvnann/gastroflow-contracts';
import type { StoreRole } from '@kvnann/gastroflow-domain';
import { queryOptions, useMutation, useQueryClient } from '@tanstack/react-query';
import { membershipsQuery } from '@/features/context/use-memberships';
import { api } from '@/lib/api';

export function memberQuery(businessId: string, memberId: string) {
  return queryOptions({
    queryKey: [businessId, 'member', memberId],
    queryFn: () => api.call(endpoints.members.get, { params: { businessId, memberId } }),
  });
}

/** The grants a member holds in one store. */
export function memberPermissionsQuery(businessId: string, storeId: string, memberId: string) {
  return queryOptions({
    queryKey: [businessId, 'member-permissions', memberId, storeId],
    queryFn: () =>
      api.call(endpoints.permissions.getForMember, { params: { businessId, storeId, memberId } }),
  });
}

/** Refreshes a member everywhere it is shown, and the signed-in user's own permissions, which a role or owner change can alter. */
function useMemberWrite<Variables>(
  businessId: string,
  memberId: string,
  write: (variables: Variables) => Promise<Member>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: write,
    onSuccess: async (member) => {
      queryClient.setQueryData(memberQuery(businessId, memberId).queryKey, member);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: [businessId, 'members'] }),
        queryClient.invalidateQueries({ queryKey: [businessId, 'member-permissions', memberId] }),
        queryClient.invalidateQueries({
          predicate: (query) => query.queryKey[2] === 'my-permissions',
        }),
        // Ownership drives owner-only pages and banners, which read the memberships.
        queryClient.invalidateQueries({ queryKey: membershipsQuery.queryKey }),
      ]);
    },
  });
}

export function useAssignStore(businessId: string, memberId: string) {
  return useMemberWrite(businessId, memberId, (variables: { storeId: string; role: StoreRole }) =>
    api.call(endpoints.members.assignStore, {
      params: { businessId, memberId, storeId: variables.storeId },
      body: { role: variables.role },
    }),
  );
}

export function useUnassignStore(businessId: string, memberId: string) {
  return useMemberWrite(businessId, memberId, (storeId: string) =>
    api.call(endpoints.members.unassignStore, { params: { businessId, memberId, storeId } }),
  );
}

export function useLeave(businessId: string, memberId: string) {
  return useMemberWrite(businessId, memberId, (leftOn: string) =>
    api.call(endpoints.members.leave, { params: { businessId, memberId }, body: { leftOn } }),
  );
}

export function useAddOwner(businessId: string, memberId: string) {
  return useMemberWrite(businessId, memberId, () =>
    api.call(endpoints.owners.add, { params: { businessId }, body: { memberId } }),
  );
}

export function useRemoveOwner(businessId: string, memberId: string) {
  return useMemberWrite(businessId, memberId, () =>
    api.call(endpoints.owners.remove, { params: { businessId, memberId } }),
  );
}

export function useSavePermissions(businessId: string, storeId: string, memberId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: PutPermissionsRequest) =>
      api.call(endpoints.permissions.putForMember, {
        params: { businessId, storeId, memberId },
        body,
      }),
    onSuccess: (saved: MemberPermissions) => {
      queryClient.setQueryData(
        memberPermissionsQuery(businessId, storeId, memberId).queryKey,
        saved,
      );
    },
  });
}
