import type { Absence } from '@kvnann/gastroflow-contracts';
import { addDays } from '@kvnann/gastroflow-domain';
import { useQueries } from '@tanstack/react-query';
import { absencesQuery } from './use-absence-queries';

// The list endpoint takes at most 92 days, so the queue reads consecutive windows. Requests
// further out than the last window are not shown (the API has no "all pending" read).
const windowDays = 90;
const windowCount = 5;
const lookBackDays = 30;

/** Requested absences from a month back to about 15 months ahead, oldest request first. */
export function usePendingAbsences(businessId: string, storeId: string, today: string | null) {
  const start = today ? addDays(today, -lookBackDays) : '';
  return useQueries({
    queries: Array.from({ length: windowCount }, (_, index) => {
      const from = start === '' ? '' : addDays(start, index * (windowDays + 1));
      return {
        ...absencesQuery(businessId, storeId, {
          from,
          to: from === '' ? '' : addDays(from, windowDays),
          status: 'requested',
        }),
        enabled: today !== null,
      };
    }),
    combine: (all) => {
      const byId = new Map<string, Absence>();
      for (const result of all)
        for (const absence of result.data ?? []) byId.set(absence.id, absence);
      const loaded = today !== null && all.every((result) => result.isSuccess);
      return {
        data: loaded
          ? [...byId.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt))
          : undefined,
        error: all.find((result) => result.error)?.error ?? null,
      };
    },
  });
}
