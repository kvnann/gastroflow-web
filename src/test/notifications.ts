import { endpoints, type Notification } from '@kvnann/gastroflow-contracts';
import { http, HttpResponse } from 'msw';
import { storeId, testId } from './fixtures';
import { endpointUrl } from './msw';

const slot = { date: '2026-12-15', startTime: '10:00', endTime: '18:00' };
const base = { storeId, storeName: 'Stammhaus' };

/** A shift notification of the given type; `previous` is only meaningful for `shift.changed`. */
export function testNotification(spec: {
  n: number;
  type?: Notification['type'];
  readAt?: string | null;
  payload?: Record<string, unknown>;
}): Notification {
  const type = spec.type ?? 'shift.assigned';
  const common = { id: testId(5000 + spec.n), createdAt: '2026-12-14T08:00:00.000Z' };
  const readAt = spec.readAt ?? null;
  const extra = spec.payload ?? {};
  switch (type) {
    case 'shift_plan.published':
      return {
        ...common,
        readAt,
        type,
        payload: { ...base, weekStarts: ['2026-12-14'], shiftCount: 3, ...extra },
      };
    case 'shift_claim.created':
      return {
        ...common,
        readAt,
        type,
        payload: {
          ...base,
          ...slot,
          shiftId: testId(1),
          claimId: testId(700),
          claimantName: 'Lena Hoffmann',
          ...extra,
        },
      };
    case 'shift_claim.rejected':
      return {
        ...common,
        readAt,
        type,
        payload: {
          ...base,
          ...slot,
          shiftId: testId(1),
          claimId: testId(700),
          reasonCode: 'manager',
          reason: null,
          ...extra,
        },
      };
    case 'shift.changed':
      return {
        ...common,
        readAt,
        type,
        payload: { ...base, ...slot, shiftId: testId(1), previous: null, ...extra },
      };
    default:
      return {
        ...common,
        readAt,
        type,
        payload: { ...base, ...slot, shiftId: testId(1), previous: null, ...extra },
      } as Notification;
  }
}

/** Empty inbox, zero unread and default preferences, so pages that show the bell load quietly. */
export function okEmptyNotifications() {
  return [
    http.get(endpointUrl(endpoints.notifications.unreadCount), () =>
      HttpResponse.json({ count: 0 }),
    ),
    http.get(endpointUrl(endpoints.notifications.list), () =>
      HttpResponse.json({ items: [], nextCursor: null }),
    ),
    http.get(endpointUrl(endpoints.notifications.getPreferences), () =>
      HttpResponse.json({ push: true, email: 'fallback' }),
    ),
  ];
}
