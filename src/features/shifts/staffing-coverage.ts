import type { Shift, StaffingException, StaffingRequirement } from '@kvnann/gastroflow-contracts';
import { isoWeekday, shiftInterval } from '@kvnann/gastroflow-domain';

export interface CoverageWindow {
  startTime: string;
  endTime: string;
  required: number;
  planned: number;
}

interface Window {
  startTime: string;
  endTime: string;
  headcount: number;
}

function windowsOf(
  requirements: readonly StaffingRequirement[],
  exceptions: readonly StaffingException[],
  date: string,
): readonly Window[] {
  const exception = exceptions.find((candidate) => candidate.date === date);
  if (exception) return exception.mode === 'closed' ? [] : exception.items;
  const weekday = isoWeekday(date);
  return requirements.filter((requirement) => requirement.weekday === weekday);
}

/**
 * Compares the staffing windows of a day (weekly requirements, or the day's exception) with the
 * planned shifts, open ones included. `planned` is the smallest number of shifts running at the
 * same time anywhere in the window, so a gap in the middle counts as missing people.
 */
export function staffingCoverage(
  requirements: readonly StaffingRequirement[],
  exceptions: readonly StaffingException[],
  shifts: readonly Pick<Shift, 'startsAt' | 'endsAt'>[],
  date: string,
  timeZone: string,
): CoverageWindow[] {
  const spans = shifts.map((shift) => ({
    start: Date.parse(shift.startsAt),
    end: Date.parse(shift.endsAt),
  }));
  const result: CoverageWindow[] = [];
  for (const window of windowsOf(requirements, exceptions, date)) {
    const interval = shiftInterval({ date, ...window }, timeZone);
    if (!interval) continue;
    const from = interval.start.getTime();
    const to = interval.end.getTime();
    const points = new Set([from]);
    for (const span of spans) {
      if (span.start > from && span.start < to) points.add(span.start);
      if (span.end > from && span.end < to) points.add(span.end);
    }
    let planned = Infinity;
    for (const point of points) {
      const running = spans.filter((span) => span.start <= point && point < span.end).length;
      planned = Math.min(planned, running);
    }
    result.push({
      startTime: window.startTime,
      endTime: window.endTime,
      required: window.headcount,
      planned,
    });
  }
  return result;
}
