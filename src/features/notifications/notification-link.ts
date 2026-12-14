import { addDays, isoWeekStart } from '@kvnann/gastroflow-domain';
import type { LinkProps } from '@tanstack/react-router';
import type { RenderableNotification } from './notification-text';

/** Where a notification leads: the claims tab for a new claim, otherwise the plan week it is about. */
export function notificationLink(n: RenderableNotification, businessId: string): LinkProps {
  const params = { businessId, storeId: n.payload.storeId };
  if (n.type === 'shift_claim.created') {
    return { to: '/b/$businessId/s/$storeId/shifts/claims', params };
  }
  const date = n.type === 'shift_plan.published' ? n.payload.weekStarts[0] : n.payload.date;
  if (date === undefined) return { to: '/b/$businessId/s/$storeId/shifts', params };
  const from = isoWeekStart(date);
  return {
    to: '/b/$businessId/s/$storeId/shifts',
    params,
    search: { from, to: addDays(from, 6) },
  };
}
