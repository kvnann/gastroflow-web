import { addDays, isoWeekStart } from '@kvnann/gastroflow-domain';

export interface MyShiftsRange {
  from: string;
  to: string;
}

export interface MyShiftsWindow {
  /** Monday of every shown week, oldest first. */
  weeks: string[];
  /** The range to fetch: the first Monday to the Sunday of the last shown week. */
  range: MyShiftsRange;
  /** True when the requested period was cut to `maxMyShiftsWeeks`. */
  clamped: boolean;
}

/** The API serves at most 92 days per request; 13 whole weeks stay inside that. */
export const maxMyShiftsWeeks = 13;

/** Four weeks ahead, today included. */
export const defaultMyShiftsDays = 27;

export function defaultMyShiftsRange(today: string): MyShiftsRange {
  return { from: today, to: addDays(today, defaultMyShiftsDays) };
}

/**
 * The whole ISO weeks that contain `from` and `to`, as week starts plus the range to fetch.
 * `to` before `from` counts as `from`; more than `maxMyShiftsWeeks` weeks are cut at the end.
 */
export function myShiftsWindow(from: string, to: string): MyShiftsWindow {
  const start = isoWeekStart(from);
  const end = isoWeekStart(to < from ? from : to);
  const weeks: string[] = [];
  for (let week = start; week <= end; week = addDays(week, 7)) weeks.push(week);
  const clamped = weeks.length > maxMyShiftsWeeks;
  const shown = clamped ? weeks.slice(0, maxMyShiftsWeeks) : weeks;
  const last = shown[shown.length - 1] ?? start;
  return { weeks: shown, range: { from: start, to: addDays(last, 6) }, clamped };
}
