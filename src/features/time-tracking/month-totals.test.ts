import { describe, expect, test } from 'vitest';
import { testId } from '@/test/fixtures';
import { testEntry } from '@/test/time-tracking';
import { monthTotals } from './month-totals';

describe('monthTotals', () => {
  test('sums three entries, one of them mixed', () => {
    const totals = monthTotals([
      testEntry({
        key: testId(1),
        workDate: '2026-12-14',
        workedMinutes: 480,
        plannedOverlapMinutes: 480,
      }),
      testEntry({
        key: testId(2),
        workDate: '2026-12-15',
        workedMinutes: 540,
        plannedOverlapMinutes: 480,
        unplannedMinutes: 60,
        unplanned: {
          status: 'mixed',
          approvedMinutes: 30,
          rejectedMinutes: 10,
          pendingMinutes: 20,
        },
      }),
      testEntry({
        key: testId(3),
        workDate: '2026-12-15',
        workedMinutes: 120,
        plannedOverlapMinutes: 0,
        unplannedMinutes: 120,
        unplanned: {
          status: 'pending',
          approvedMinutes: 0,
          rejectedMinutes: 0,
          pendingMinutes: 120,
        },
      }),
    ]);
    expect(totals).toMatchObject({
      workedMinutes: 1140,
      plannedOverlapMinutes: 960,
      approvedMinutes: 30,
      pendingMinutes: 140,
      rejectedMinutes: 10,
    });
    expect(totals.days).toEqual(
      new Map([
        ['2026-12-14', 480],
        ['2026-12-15', 660],
      ]),
    );
  });
});
