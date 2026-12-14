import type { StaffingException, StaffingRequirement } from '@kvnann/gastroflow-contracts';
import { describe, expect, test } from 'vitest';
import { testId } from '@/test/fixtures';
import { testShift } from '@/test/shifts';
import { staffingCoverage } from './staffing-coverage';

function req(
  startTime: string,
  endTime: string,
  headcount: number,
  weekday = 2,
): StaffingRequirement {
  return { id: testId(700), weekday, startTime, endTime, headcount, description: null };
}

function shiftAt(startTime: string, endTime: string, date = '2026-12-15') {
  return testShift({ id: testId(Math.floor(Math.random() * 1e6)), date, startTime, endTime });
}

const berlin = 'Europe/Berlin';

describe('staffingCoverage', () => {
  test('shows a missing person', () => {
    expect(
      staffingCoverage(
        [req('10:00', '15:00', 2)],
        [],
        [shiftAt('10:00', '15:00')],
        '2026-12-15',
        berlin,
      ),
    ).toEqual([{ startTime: '10:00', endTime: '15:00', required: 2, planned: 1 }]);
  });

  test('planned is the lowest head count over the window', () => {
    const shifts = [shiftAt('10:00', '15:00'), shiftAt('10:00', '12:00')];
    expect(
      staffingCoverage([req('10:00', '15:00', 2)], [], shifts, '2026-12-15', berlin)[0]?.planned,
    ).toBe(1);
  });

  test('only requirements of the weekday apply', () => {
    expect(staffingCoverage([req('10:00', '15:00', 2, 3)], [], [], '2026-12-15', berlin)).toEqual(
      [],
    );
  });

  test('a closing exception removes the windows', () => {
    const closed: StaffingException = {
      id: testId(701),
      date: '2026-12-15',
      mode: 'closed',
      items: [],
      note: null,
    };
    expect(
      staffingCoverage([req('10:00', '15:00', 2)], [closed], [], '2026-12-15', berlin),
    ).toEqual([]);
  });

  test('a replacing exception brings its own windows', () => {
    const replace: StaffingException = {
      id: testId(701),
      date: '2026-12-15',
      mode: 'replace',
      items: [{ startTime: '12:00', endTime: '14:00', headcount: 1, description: null }],
      note: null,
    };
    expect(
      staffingCoverage(
        [req('10:00', '15:00', 2)],
        [replace],
        [shiftAt('12:00', '14:00')],
        '2026-12-15',
        berlin,
      ),
    ).toEqual([{ startTime: '12:00', endTime: '14:00', required: 1, planned: 1 }]);
  });

  test('a shift from the evening before covers the early window', () => {
    const night = shiftAt('22:00', '06:00', '2026-12-14');
    expect(
      staffingCoverage([req('04:00', '06:00', 1)], [], [night], '2026-12-15', berlin)[0]?.planned,
    ).toBe(1);
  });
});
