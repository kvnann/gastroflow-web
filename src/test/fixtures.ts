import {
  endpoints,
  type Business,
  type Member,
  type Membership,
  type MyPermissions,
  type Store,
} from '@kvnann/gastroflow-contracts';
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

/** A business as the API returns it; `createdAt` drives the owner two-factor deadline. */
export function testBusiness(id: string, createdAt: string = new Date().toISOString()): Business {
  return {
    id,
    country: 'DE',
    status: 'active',
    createdAt,
    displayName: 'Schneider Gastro',
    legalName: 'Schneider Gastro GmbH',
    address: { street: 'Hauptstraße 1', postalCode: '10115', city: 'Berlin' },
    taxNumber: null,
  };
}

/** Answers every business lookup with a business created at `createdAt` (default: just now). */
export function okBusiness(createdAt?: string) {
  return http.get(endpointUrl(endpoints.businesses.get), ({ params }) =>
    HttpResponse.json(testBusiness(String(params.businessId), createdAt)),
  );
}

/** An ISO instant `days` full days (plus an hour) in the past. */
export function daysAgo(days: number): string {
  return new Date(Date.now() - days * 86_400_000 - 3_600_000).toISOString();
}

/** A store as the stores endpoints return it. */
export function testStore(spec: Partial<Store> & { id: string }): Store {
  return {
    businessId,
    name: 'Stammhaus',
    address: { street: 'Hauptstraße 1', postalCode: '10115', city: 'Berlin' },
    region: 'DE-BE',
    timezone: 'Europe/Berlin',
    phone: null,
    status: 'active',
    ...spec,
  };
}

/** Answers store lookups from `stores`, by id. */
export function okStoreGet(stores: Store[]) {
  return http.get(endpointUrl(endpoints.stores.get), ({ params }) => {
    const store = stores.find((candidate) => candidate.id === params.storeId);
    return store
      ? HttpResponse.json(store)
      : HttpResponse.json({ code: 'NOT_FOUND', message: 'NOT_FOUND' }, { status: 404 });
  });
}

/** Narrows an indexed access in a test; fails loudly instead of asserting. */
export function defined<T>(value: T | undefined): T {
  if (value === undefined) throw new Error('Expected a value');
  return value;
}

/** A team member of the default business, assigned to the first store as a worker. */
export function testMember(spec: Partial<Member> = {}): Member {
  return {
    id: testId(500),
    userId: testId(501),
    firstName: 'Jonas',
    lastName: 'Weber',
    email: 'jonas.weber@example.com',
    isOwner: false,
    clockCode: 4711,
    status: 'active',
    birthDate: null,
    joinedAt: '2026-01-01T00:00:00.000Z',
    leftOn: null,
    stores: [{ storeId, role: 'worker', active: true }],
    ...spec,
  };
}
