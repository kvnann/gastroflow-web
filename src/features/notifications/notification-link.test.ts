import { describe, expect, test } from 'vitest';
import { businessId, storeId, testId } from '@/test/fixtures';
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

  test('an availability request opens the form', () => {
    const link = notificationLink(
      {
        ...testNotification({ n: 4 }),
        type: 'availability_request.opened',
        payload: {
          storeId,
          storeName: 'Stammhaus',
          requestId: testId(9),
          from: '2026-12-21',
          to: '2027-01-03',
          deadline: '2026-12-15T17:00:00.000Z',
        },
      },
      businessId,
    );
    expect(link).toEqual({
      to: '/b/$businessId/s/$storeId/availability/$requestId/my-response',
      params: { businessId, storeId, requestId: testId(9) },
    });
  });

  test('a time correction links to the day view of its work date', () => {
    expect(
      notificationLink(
        testNotification({
          n: 9,
          type: 'time_correction.created',
          payload: { workDate: '2026-12-15' },
        }),
        businessId,
      ),
    ).toMatchObject({
      to: '/b/$businessId/s/$storeId/time-tracking/day',
      params: { businessId, storeId },
      search: { date: '2026-12-15' },
    });
  });
});
