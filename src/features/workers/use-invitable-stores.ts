import { hasAccess } from '@kvnann/gastroflow-domain';
import { useQueries } from '@tanstack/react-query';
import { myPermissionsQuery, toActor } from '@/features/access/use-access';
import { useMemberships } from '@/features/context/use-memberships';

export interface InvitableStore {
  id: string;
  name: string;
  /** Whether the signed-in user may invite managers here: owners and managers of the store. */
  canInviteManager: boolean;
}

/** Stores of the business in which the signed-in user holds `workers: edit`, and so may invite. */
export function useInvitableStores(businessId: string): {
  stores: InvitableStore[];
  ready: boolean;
} {
  const { data: memberships } = useMemberships();
  const active =
    memberships
      ?.find((membership) => membership.business.id === businessId)
      ?.stores.filter((store) => store.status === 'active') ?? [];
  const results = useQueries({
    queries: active.map((store) => myPermissionsQuery(businessId, store.id)),
  });
  const stores: InvitableStore[] = [];
  active.forEach((store, index) => {
    const permissions = results[index]?.data;
    if (!permissions) return;
    const actor = toActor(permissions);
    if (!hasAccess(actor, 'workers', 'edit')) return;
    stores.push({
      id: store.id,
      name: store.name,
      canInviteManager: actor.isOwner || actor.role === 'manager',
    });
  });
  return {
    stores,
    ready: memberships !== undefined && results.every((result) => !result.isPending),
  };
}
