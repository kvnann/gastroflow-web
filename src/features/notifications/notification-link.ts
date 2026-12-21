import { addDays, isoWeekStart } from '@kvnann/gastroflow-domain';
import type { LinkProps } from '@tanstack/react-router';
import type { RenderableNotification } from './notification-text';

/** Where a notification leads: the claims tab for a new claim, otherwise the plan week it is about. */
export function notificationLink(n: RenderableNotification, businessId: string): LinkProps {
  const params = { businessId, storeId: n.payload.storeId };
  if (n.type === 'shift_claim.created') {
    return { to: '/b/$businessId/s/$storeId/shifts/claims', params };
  }
  if (n.type === 'availability_request.opened' || n.type === 'availability_request.reminder') {
    return {
      to: '/b/$businessId/s/$storeId/availability/$requestId/my-response',
      params: { ...params, requestId: n.payload.requestId },
    };
  }
  if (n.type === 'absence.requested') {
    return { to: '/b/$businessId/s/$storeId/absences/requests', params };
  }
  if (
    n.type === 'absence.approved' ||
    n.type === 'absence.rejected' ||
    n.type === 'absence.recorded' ||
    n.type === 'absence.cancelled'
  ) {
    return { to: '/b/$businessId/me/vacation', params: { businessId } };
  }
  if (n.type === 'time_correction.created') {
    return {
      to: '/b/$businessId/s/$storeId/time-tracking/day',
      params,
      search: { date: n.payload.workDate },
    };
  }
  const date =
    n.type === 'shift_plan.published'
      ? n.payload.weekStarts[0]
      : 'date' in n.payload
        ? n.payload.date
        : 'from' in n.payload
          ? n.payload.from
          : undefined;
  if (date === undefined) return { to: '/b/$businessId/s/$storeId/shifts', params };
  const from = isoWeekStart(date);
  return {
    to: '/b/$businessId/s/$storeId/shifts',
    params,
    search: { from, to: addDays(from, 6) },
  };
}
