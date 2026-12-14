import { addDays, isoWeekStart } from '@kvnann/gastroflow-domain';

export interface PlanRange {
  from: string;
  to: string;
}

/** The API serves at most this many days per plan request. */
export const maxRangeDays = 42;

/** Four weeks starting with the week of `today`. */
export function defaultRange(today: string): PlanRange {
  const from = isoWeekStart(today);
  return { from, to: addDays(from, 27) };
}

/**
 * Turns the route search into a valid range: whole ISO weeks, `to` not before `from`, at most
 * `maxRangeDays` days, and the default range when a value is missing.
 */
export function normalizeRange(
  search: { from?: string | undefined; to?: string | undefined },
  today: string,
): PlanRange {
  if (search.from === undefined && search.to === undefined) return defaultRange(today);
  const from = isoWeekStart(search.from ?? search.to ?? today);
  const requestedTo = search.to !== undefined && search.to >= from ? search.to : from;
  const to = addDays(isoWeekStart(requestedTo), 6);
  const limit = addDays(from, maxRangeDays - 1);
  return { from, to: to > limit ? limit : to };
}

/** The range shifted by whole weeks. */
export function moveRange(range: PlanRange, weeks: number): PlanRange {
  return { from: addDays(range.from, weeks * 7), to: addDays(range.to, weeks * 7) };
}
