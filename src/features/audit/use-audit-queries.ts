import { endpoints, type AuditQuery } from '@kvnann/gastroflow-contracts';
import { infiniteQueryOptions } from '@tanstack/react-query';
import { api } from '@/lib/api';

export const auditPageSize = 25;

export interface AuditFilter {
  action: string;
  from: string;
  to: string;
}

/**
 * Audit entries of one store, newest first. The API reads `from`/`to` as days in the store's
 * time zone, so the store id always travels with them.
 */
export function auditQuery(businessId: string, storeId: string, filter: AuditFilter) {
  return infiniteQueryOptions({
    queryKey: [businessId, 'audit', storeId, filter],
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam }) => {
      const query: AuditQuery = { storeId, limit: auditPageSize };
      if (filter.action) query.action = filter.action;
      if (filter.from) query.from = filter.from;
      if (filter.to) query.to = filter.to;
      if (pageParam) query.cursor = pageParam;
      return api.call(endpoints.audit.list, { params: { businessId }, query });
    },
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
}
