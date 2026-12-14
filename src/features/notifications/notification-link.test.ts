import { describe, expect, test } from 'vitest';
import { businessId, storeId } from '@/test/fixtures';
import { testNotification } from '@/test/notifications';
import { notificationLink } from './notification-link';

describe('notificationLink', () => {
  test('shift_claim.created links to the claims tab', () => {
    expect(
      notificationLink(testNotification({ n: 1, type: 'shift_claim.created' }), businessId),
    ).toMatchObject({
      to: '/b/$businessId/s/$storeId/shifts/claims',
      params: { businessId, storeId },
    });
  });

  test('a shift links to the plan week it is in', () => {
    expect(
      notificationLink(testNotification({ n: 2, payload: { date: '2026-12-16' } }), businessId),
    ).toEqual({
      to: '/b/$businessId/s/$storeId/shifts',
      params: { businessId, storeId },
      search: { from: '2026-12-14', to: '2026-12-20' },
    });
  });

  test('a published plan links to its first week', () => {
    expect(
      notificationLink(
        testNotification({
          n: 3,
          type: 'shift_plan.published',
          payload: { weekStarts: ['2026-12-21', '2026-12-28'] },
        }),
        businessId,
      ),
    ).toMatchObject({ search: { from: '2026-12-21', to: '2026-12-27' } });
  });
});
