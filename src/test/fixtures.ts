import { endpoints, type Membership, type MyPermissions } from '@kvnann/gastroflow-contracts';
import type { PermissionLevel, Section } from '@kvnann/gastroflow-domain';
import { http, HttpResponse } from 'msw';
import { endpointUrl } from './msw';

/** A valid UUID that is stable per number, so tests can name entities. */
export function testId(n: number): string {
  return `0195f3a0-7b1c-7d2e-8f3a-${n.toString().padStart(12, '0')}`;
}

export interface TestStore {
  id: string;
  name: string;
  role?: 'owner' | 'manager' | 'worker';
  status?: 'active' | 'archived';
}

/** A membership of the test user in one business. */
export function testMembership(spec: {
  businessId: string;
  name: string;
  owner?: boolean;
  stores: TestStore[];
}): Membership {
  return {
    business: { id: spec.businessId, displayName: spec.name, status: 'active' },
    memberId: testId(900),
    isOwner: spec.owner ?? false,
    clockCode: 1234,
    hasPin: false,
    stores: spec.stores.map((store) => ({
      id: store.id,
      name: store.name,
      role: store.role ?? (spec.owner ? 'owner' : 'worker'),
      status: store.status ?? 'active',
    })),
  };
}

export const businessId = testId(1);
export const storeId = testId(11);
export const secondStoreId = testId(12);
export const otherBusinessId = testId(2);
export const otherStoreId = testId(21);

/** One owned business with two stores: the default for signed-in tests. */
export const defaultMemberships: Membership[] = [
  testMembership({
    businessId,
    name: 'Schneider Gastro',
    owner: true,
    stores: [
      { id: storeId, name: 'Stammhaus' },
      { id: secondStoreId, name: 'Altstadt' },
    ],
  }),
];

export const ownerPermissions: MyPermissions = { isOwner: true, role: null, grants: [] };

/** Effective permissions of a manager or worker; sections not listed have no grant. */
export function memberPermissions(
  role: 'manager' | 'worker',
  grants: Partial<Record<Section, PermissionLevel | { level: PermissionLevel; canGrant: boolean }>>,
): MyPermissions {
  return {
    isOwner: false,
    role,
    grants: (
      Object.entries(grants) as [
        Section,
        PermissionLevel | { level: PermissionLevel; canGrant: boolean },
      ][]
    ).map(([section, grant]) =>
      typeof grant === 'string'
        ? { section, level: grant, canGrant: false }
        : { section, ...grant },
    ),
  };
}

export type PermissionsFor = MyPermissions | ((storeId: string) => MyPermissions);

export function okMemberships(memberships: Membership[]) {
  return http.get(endpointUrl(endpoints.me.memberships), () => HttpResponse.json(memberships));
}

export function okMyPermissions(permissions: PermissionsFor) {
  return http.get(endpointUrl(endpoints.permissions.mine), ({ params }) =>
    HttpResponse.json(
      typeof permissions === 'function' ? permissions(String(params.storeId)) : permissions,
    ),
  );
}

/** URL of a store page in the default context. */
export function storePath(section = 'dashboard', store: string = storeId): string {
  return `/b/${businessId}/s/${store}/${section}`;
}
