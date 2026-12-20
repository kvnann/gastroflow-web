import type { PublicHoliday } from '@kvnann/gastroflow-contracts';
import { countVacationDays, vacationDates, type Weekday } from '@kvnann/gastroflow-domain';

export interface VacationPreview {
  days: number;
  holidaysInside: { date: string; key: PublicHoliday['key'] }[];
}

/**
 * The days a vacation would cost and the public holidays inside it. Only a preview: the API counts
 * again when the request is saved, with the member's contract and certified sick days.
 */
export function vacationPreview(input: {
  from: string;
  to: string;
  workingWeekdays: readonly Weekday[];
  holidays: { dates: ReadonlySet<string>; keys: ReadonlyMap<string, PublicHoliday['key']> };
}): VacationPreview {
  const { from, to, workingWeekdays, holidays } = input;
  if (from > to) return { days: 0, holidaysInside: [] };
  const days = countVacationDays({ from, to, workingWeekdays, holidays: holidays.dates });
  // Only holidays that fall on a working weekday are interesting: they are the days not deducted.
  const working = new Set(vacationDates({ from, to, workingWeekdays, holidays: new Set() }));
  const holidaysInside = [...working]
    .filter((date) => holidays.dates.has(date))
    .map((date) => ({ date, key: holidays.keys.get(date) }))
    .filter(
      (entry): entry is { date: string; key: PublicHoliday['key'] } => entry.key !== undefined,
    );
  return { days, holidaysInside };
}
