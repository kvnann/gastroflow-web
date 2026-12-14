import { endpoints } from '@kvnann/gastroflow-contracts';
import { queryOptions } from '@tanstack/react-query';
import { api } from '@/lib/api';

export function openShiftsQuery(
  businessId: string,
  storeId: string,
  range: { from: string; to: string },
) {
  return queryOptions({
    queryKey: [businessId, storeId, 'open-shifts', range],
    queryFn: () =>
      api.call(endpoints.openShifts.list, { params: { businessId, storeId }, query: range }),
  });
}
