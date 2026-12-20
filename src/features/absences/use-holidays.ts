import { endpoints, type PublicHoliday, type Region } from '@kvnann/gastroflow-contracts';
import { queryOptions, useQueries } from '@tanstack/react-query';
import { api } from '@/lib/api';

export function holidaysQuery(region: Region, year: number) {
  return queryOptions({
    queryKey: ['public-holidays', region, year],
    queryFn: () => api.call(endpoints.publicHolidays.list, { query: { region, year } }),
    // Holidays of a past or future year do not change while the app is open.
    staleTime: Infinity,
  });
}

export interface Holidays {
  /** Dates (`YYYY-MM-DD`) that are public holidays. */
  dates: ReadonlySet<string>;
  /** Holiday key by date, for the translated name. */
  keys: ReadonlyMap<string, PublicHoliday['key']>;
}

const none: Holidays = { dates: new Set(), keys: new Map() };

/** The public holidays of a state in the given years; empty until they are loaded or without a region. */
export function useHolidays(region: Region | undefined, years: readonly number[]): Holidays {
  return useQueries({
    queries: years.map((year) => ({
      ...holidaysQuery(region ?? 'DE-BE', year),
      enabled: !!region,
    })),
    combine: (results) => {
      const keys = new Map<string, PublicHoliday['key']>();
      for (const { data } of results)
        for (const holiday of data ?? []) keys.set(holiday.date, holiday.key);
      return keys.size === 0 ? none : { dates: new Set(keys.keys()), keys };
    },
  });
}
