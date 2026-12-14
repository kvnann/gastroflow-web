import type { Membership } from '@kvnann/gastroflow-contracts';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { readLastContext, resolveContext, writeLastContext } from './resolve-context';

interface Spec {
  biz: string;
  stores: string[];
  archived?: string[];
}

function m({ biz, stores, archived = [] }: Spec): Membership {
  return {
    business: { id: biz, displayName: `Business ${biz}`, status: 'active' },
    memberId: `member-${biz}`,
    isOwner: false,
    clockCode: 1234,
    hasPin: false,
    stores: [
      ...stores.map((id) => ({
        id,
        name: `Store ${id}`,
        role: 'worker' as const,
        status: 'active' as const,
      })),
      ...archived.map((id) => ({
        id,
        name: `Store ${id}`,
        role: 'worker' as const,
        status: 'archived' as const,
      })),
    ],
  };
}

describe('resolveContext', () => {
  test('keeps a valid last context', () => {
    const memberships = [m({ biz: 'b1', stores: ['s1'] }), m({ biz: 'b2', stores: ['s2', 's3'] })];
    expect(resolveContext(memberships, { businessId: 'b2', storeId: 's3' })).toEqual({
      businessId: 'b2',
      storeId: 's3',
    });
  });

  test('without a last context uses the first store of the first membership', () => {
    const memberships = [m({ biz: 'b1', stores: ['s1', 's2'] }), m({ biz: 'b2', stores: ['s3'] })];
    expect(resolveContext(memberships, null)).toEqual({ businessId: 'b1', storeId: 's1' });
  });

  test('invalid last context falls back to first membership', () => {
    expect(
      resolveContext([m({ biz: 'b1', stores: ['s1'] })], { businessId: 'b1', storeId: 'gone' }),
    ).toEqual({ businessId: 'b1', storeId: 's1' });
  });

  test('a last context in a business the user left falls back to the first membership', () => {
    expect(
      resolveContext([m({ biz: 'b1', stores: ['s1'] })], { businessId: 'left', storeId: 's9' }),
    ).toEqual({ businessId: 'b1', storeId: 's1' });
  });

  test('a store of another business does not match the last context', () => {
    const memberships = [m({ biz: 'b1', stores: ['s1'] }), m({ biz: 'b2', stores: ['s2'] })];
    expect(resolveContext(memberships, { businessId: 'b1', storeId: 's2' })).toEqual({
      businessId: 'b1',
      storeId: 's1',
    });
  });

  test('archived stores are skipped', () => {
    const memberships = [
      m({ biz: 'b1', stores: [], archived: ['old'] }),
      m({ biz: 'b2', stores: ['s2'] }),
    ];
    expect(resolveContext(memberships, { businessId: 'b1', storeId: 'old' })).toEqual({
      businessId: 'b2',
      storeId: 's2',
    });
  });

  test('no memberships → null (onboarding)', () => {
    expect(resolveContext([], null)).toBeNull();
  });
});

describe('last context storage', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  test('round-trips', () => {
    writeLastContext({ businessId: 'b1', storeId: 's1' });
    expect(readLastContext()).toEqual({ businessId: 'b1', storeId: 's1' });
    expect(localStorage.getItem('gf.lastContext')).toBe('{"businessId":"b1","storeId":"s1"}');
  });

  test.each([['not json'], ['{"businessId":1}'], ['null'], ['[]']])('ignores %s', (value) => {
    localStorage.setItem('gf.lastContext', value);
    expect(readLastContext()).toBeNull();
  });

  test('is null when nothing is stored', () => {
    expect(readLastContext()).toBeNull();
  });

  test('survives storage that throws', () => {
    const getItem = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    try {
      expect(readLastContext()).toBeNull();
    } finally {
      getItem.mockRestore();
    }
  });
});
