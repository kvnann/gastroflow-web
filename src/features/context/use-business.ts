import { endpoints } from '@kvnann/gastroflow-contracts';
import { queryOptions } from '@tanstack/react-query';
import { api } from '@/lib/api';

export function businessQuery(businessId: string) {
  return queryOptions({
    queryKey: ['business', businessId],
    queryFn: () => api.call(endpoints.businesses.get, { params: { businessId } }),
    staleTime: 5 * 60_000,
  });
}
