import { endpoints, type MyPermissions } from '@kvnann/gastroflow-contracts';
import {
  checkGrant,
  hasAccess,
  type Grant,
  type Section,
  type StoreActor,
  type StoreRole,
} from '@kvnann/gastroflow-domain';
import { queryOptions, useQuery } from '@tanstack/react-query';
import { useMemberships } from '@/features/context/use-memberships';
import { useStoreContext } from '@/features/context/use-store-context';
import { api } from '@/lib/api';

/** The signed-in member's effective permissions in one store. */
export function myPermissionsQuery(businessId: string, storeId: string) {
  return queryOptions({
    queryKey: [businessId, storeId, 'my-permissions'],
    queryFn: () => api.call(endpoints.permissions.mine, { params: { businessId, storeId } }),
    staleTime: 30_000,
  });
}

/** Converts the API's permission list into the actor the shared domain rules work on. */
export function toActor(permissions: MyPermissions): StoreActor {
  const grants: StoreActor['grants'] = {};
  for (const { section, level, canGrant } of permissions.grants)
    grants[section] = { level, canGrant };
  return { isOwner: permissions.isOwner, role: permissions.role, grants };
}

const noAccess: StoreActor = { isOwner: false, role: null, grants: {} };

/** `checkGrant` for the signed-in member as granter; `current` is the grant the target holds now. */
export function checkGrantAs(
  actor: StoreActor,
  granterMemberId: string,
  target: { memberId: string; role: StoreRole },
  section: Section,
  requested: Grant,
  current?: Grant,
): ReturnType<typeof checkGrant> {
  return checkGrant({
    granter: actor,
    granterMemberId,
    targetMemberId: target.memberId,
    targetRole: target.role,
    section,
    requested,
    ...(current ? { current } : {}),
  });
}

export interface Access {
  actor: StoreActor;
  isOwner: boolean;
  /** False until the permissions of the current store are known; until then nothing is granted. */
  ready: boolean;
  can(section: Section, level: 'view' | 'edit'): boolean;
  /**
   * Whether the signed-in member may change `target`'s grant on a section from `current`
   * (default: no grant) to `requested`, by the same rules the API applies.
   */
  canGrantFor(
    target: { memberId: string; role: StoreRole },
    section: Section,
    requested: Grant,
    current?: Grant,
  ): ReturnType<typeof checkGrant>;
}

/** Permissions of the signed-in user in the current store, with the shared domain checks. */
export function useAccess(): Access {
  const context = useStoreContext();
  const { data: memberships } = useMemberships();
  const { data } = useQuery({
    ...myPermissionsQuery(context?.businessId ?? '', context?.storeId ?? ''),
    enabled: context !== null,
  });
  const actor = data ? toActor(data) : noAccess;
  const granterMemberId =
    memberships?.find((membership) => membership.business.id === context?.businessId)?.memberId ??
    '';
  return {
    actor,
    isOwner: actor.isOwner,
    ready: data !== undefined,
    can: (section, level) => hasAccess(actor, section, level),
    canGrantFor: (target, section, requested, current) =>
      checkGrantAs(actor, granterMemberId, target, section, requested, current),
  };
}
