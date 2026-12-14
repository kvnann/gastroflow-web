import {
  endpoints,
  type CreateInvitationRequest,
  type MemberListQuery,
} from '@kvnann/gastroflow-contracts';
import {
  infiniteQueryOptions,
  queryOptions,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import { api } from '@/lib/api';

export const memberPageSize = 25;

export interface MemberFilter {
  search: string;
  status: 'all' | 'active' | 'left';
}

/** Members of one store, a page per cursor; the filter is part of the key so each view pages alone. */
export function membersQuery(businessId: string, storeId: string, filter: MemberFilter) {
  return infiniteQueryOptions({
    queryKey: [businessId, 'members', storeId, filter],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => {
      const query: MemberListQuery = { storeId, limit: memberPageSize };
      if (filter.search) query.search = filter.search;
      if (filter.status !== 'all') query.status = filter.status;
      if (pageParam) query.cursor = pageParam;
      return api.call(endpoints.members.list, { params: { businessId }, query });
    },
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
}

export function invitationsQuery(businessId: string) {
  return queryOptions({
    queryKey: [businessId, 'invitations'],
    queryFn: () => api.call(endpoints.invitations.list, { params: { businessId }, query: {} }),
  });
}

function useRefreshInvitations(businessId: string) {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: invitationsQuery(businessId).queryKey });
}

export function useCreateInvitation(businessId: string) {
  const refresh = useRefreshInvitations(businessId);
  return useMutation({
    mutationFn: (body: CreateInvitationRequest) =>
      api.call(endpoints.invitations.create, { params: { businessId }, body }),
    onSuccess: refresh,
  });
}

export function useResendInvitation(businessId: string) {
  const refresh = useRefreshInvitations(businessId);
  return useMutation({
    mutationFn: (invitationId: string) =>
      api.call(endpoints.invitations.resend, { params: { businessId, invitationId } }),
    onSuccess: refresh,
  });
}

export function useRevokeInvitation(businessId: string) {
  const refresh = useRefreshInvitations(businessId);
  return useMutation({
    mutationFn: (invitationId: string) =>
      api.call(endpoints.invitations.revoke, { params: { businessId, invitationId } }),
    onSuccess: refresh,
  });
}
