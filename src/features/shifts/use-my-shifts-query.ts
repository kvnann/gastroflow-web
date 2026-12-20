import { endpoints } from '@kvnann/gastroflow-contracts';
import { queryOptions } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { MyShiftsRange } from './my-shifts-range';

/** The signed-in member's published shifts across all stores of a business. */
export function myShiftsQuery(businessId: string, range: MyShiftsRange) {
  return queryOptions({
    queryKey: [businessId, 'me', 'shifts', range],
    queryFn: () => api.call(endpoints.me.shifts, { params: { businessId }, query: range }),
  });
}
