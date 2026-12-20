import {
  availabilityDaySchema,
  type AvailabilityDay,
  type AvailabilityRange,
  type SubmitAvailabilityRequest,
} from '@kvnann/gastroflow-contracts';
import { addDays, daysBetween, minutesOfDay, timeOfMinutes } from '@kvnann/gastroflow-domain';

export type DayKind = AvailabilityDay['kind'];

/** One day of the form; `ranges` only matters for `available` (empty means the whole day). */
export interface DayState {
  date: string;
  kind: DayKind;
  ranges: AvailabilityRange[];
}

export const maxRangesPerDay = 3;
const defaultStart = 9 * 60;
const defaultLength = 8 * 60;
const nextLength = 2 * 60;
const lastMinute = 23 * 60 + 45;

/** Every date of the period, Monday of the first week to Sunday of the last. */
export function periodDates(period: { from: string; to: string }): string[] {
  return Array.from({ length: daysBetween(period.from, period.to) + 1 }, (_, index) =>
    addDays(period.from, index),
  );
}

/** One state per date; days without a stored answer start as unavailable. */
export function initialDays(
  period: { from: string; to: string },
  existing: readonly AvailabilityDay[] = [],
): DayState[] {
  const byDate = new Map(existing.map((day) => [day.date, day]));
  return periodDates(period).map((date) => {
    const stored = byDate.get(date);
    if (!stored) return { date, kind: 'unavailable', ranges: [] };
    return {
      date,
      kind: stored.kind,
      ranges: stored.kind === 'available' ? stored.ranges.map((range) => ({ ...range })) : [],
    };
  });
}

function update(
  days: readonly DayState[],
  date: string,
  change: (day: DayState) => DayState,
): DayState[] {
  return days.map((day) => (day.date === date ? change(day) : day));
}

export function setKind(days: readonly DayState[], date: string, kind: DayKind): DayState[] {
  return update(days, date, (day) => ({
    ...day,
    kind,
    ranges: kind === 'available' ? day.ranges : [],
  }));
}

/** The range a new row starts with: a day shift first, then two hours after the last range. */
export function nextRange(ranges: readonly AvailabilityRange[]): AvailabilityRange | null {
  const last = ranges[ranges.length - 1];
  const start = last ? minutesOfDay(last.endTime) : defaultStart;
  if (start > lastMinute) return null;
  const end = Math.min(start + (last ? nextLength : defaultLength), lastMinute + 14);
  return { startTime: timeOfMinutes(start), endTime: timeOfMinutes(end) };
}

function toDay(day: DayState): AvailabilityDay {
  if (day.kind === 'available') {
    return { kind: 'available', date: day.date, ranges: day.ranges };
  }
  return { kind: day.kind, date: day.date };
}

/** Whether the day passes the same rules the API applies: at most three ranges, none overlapping. */
export function isDayValid(day: DayState): boolean {
  return availabilityDaySchema.safeParse(toDay(day)).success;
}

/** Adds a range; `null` when the day is full or the range would overlap another one. */
export function addRange(
  days: readonly DayState[],
  date: string,
  range: AvailabilityRange,
): DayState[] | null {
  const next = update(days, date, (day) => ({
    ...day,
    kind: 'available',
    ranges: [...day.ranges, range],
  }));
  const changed = next.find((day) => day.date === date);
  return changed && isDayValid(changed) ? next : null;
}

export function replaceRange(
  days: readonly DayState[],
  date: string,
  index: number,
  range: AvailabilityRange,
): DayState[] {
  return update(days, date, (day) => ({
    ...day,
    ranges: day.ranges.map((existing, position) => (position === index ? range : existing)),
  }));
}

export function removeRange(days: readonly DayState[], date: string, index: number): DayState[] {
  return update(days, date, (day) => ({
    ...day,
    ranges: day.ranges.filter((_, position) => position !== index),
  }));
}

function copyOf(day: DayState, date: string): DayState {
  return { date, kind: day.kind, ranges: day.ranges.map((range) => ({ ...range })) };
}

/** Copies the seven days before `weekStart` onto the week starting there, weekday by weekday. */
export function copyPreviousWeek(days: readonly DayState[], weekStart: string): DayState[] {
  const byDate = new Map(days.map((day) => [day.date, day]));
  return days.map((day) => {
    const offset = daysBetween(weekStart, day.date);
    const source = offset >= 0 && offset < 7 ? byDate.get(addDays(day.date, -7)) : undefined;
    return source ? copyOf(source, day.date) : day;
  });
}

/** Gives every day the kind and ranges of `date`. */
export function copyToAll(days: readonly DayState[], date: string): DayState[] {
  const source = days.find((day) => day.date === date);
  return source ? days.map((day) => copyOf(source, day.date)) : [...days];
}

/** The request body: every date once, `ranges: []` for a whole day. */
export function toRequest(
  days: readonly DayState[],
  note: string,
  version?: number,
): SubmitAvailabilityRequest {
  const trimmed = note.trim();
  return {
    days: days.map(toDay),
    note: trimmed === '' ? null : trimmed,
    ...(version === undefined ? {} : { version }),
  };
}
