import type { Shift } from '@kvnann/gastroflow-contracts';
import { describe, expect, test } from 'vitest';
import { testId } from '@/test/fixtures';
import { testRoster, testShift, testView } from '@/test/shifts';
import { cellKey, createGroupCache, gridRows, groupShifts } from './group-shifts';

const lena = testId(401);
const sara = testId(402);

describe('groupShifts', () => {
  test('cells are keyed by member and date', () => {
    const { cells } = groupShifts(
      testView({
        shifts: [
          testShift({ id: testId(1), assigneeMemberId: lena, date: '2026-12-15' }),
          testShift({ id: testId(2), assigneeMemberId: null, date: '2026-12-15' }),
        ],
      }),
    );
    expect([...cells.keys()].sort()).toEqual([`${lena}|2026-12-15`, 'open|2026-12-15']);
    expect(cellKey(lena, '2026-12-15')).toBe(`${lena}|2026-12-15`);
    expect(cellKey(null, '2026-12-15')).toBe('open|2026-12-15');
  });

  test('shifts of a cell are sorted by start', () => {
    const { cells } = groupShifts(
      testView({
        shifts: [
          testShift({
            id: testId(1),
            assigneeMemberId: lena,
            date: '2026-12-15',
            startTime: '17:00',
            endTime: '22:00',
          }),
          testShift({
            id: testId(2),
            assigneeMemberId: lena,
            date: '2026-12-15',
            startTime: '09:00',
            endTime: '14:00',
          }),
        ],
      }),
    );
    expect(cells.get(`${lena}|2026-12-15`)?.map((shift) => shift.id)).toEqual([
      testId(2),
      testId(1),
    ]);
  });

  test('weeks are Monday-aligned runs of seven dates covering the range', () => {
    const { weeks } = groupShifts(testView({ from: '2026-12-14', to: '2027-01-10' }));
    expect(weeks).toHaveLength(4);
    expect(weeks[0]).toEqual([
      '2026-12-14',
      '2026-12-15',
      '2026-12-16',
      '2026-12-17',
      '2026-12-18',
      '2026-12-19',
      '2026-12-20',
    ]);
    expect(weeks[3]?.[6]).toBe('2027-01-10');
  });

  test('unchanged cells keep their identity after a refetch', () => {
    const shifts = [
      testShift({ id: testId(1), assigneeMemberId: sara, date: '2026-12-16' }),
      testShift({ id: testId(2), assigneeMemberId: lena, date: '2026-12-15' }),
    ];
    const a = groupShifts(testView({ shifts }));
    // A refetch delivers new objects with the same content.
    const refetched = shifts.map((shift) => ({ ...shift }));
    const b = groupShifts(
      testView({
        shifts: [
          refetched[0] as Shift,
          { ...(refetched[1] as Shift), assigneeMemberId: null, version: 2 },
        ],
      }),
    );
    expect(b.cells.get(`${sara}|2026-12-16`)).toBe(a.cells.get(`${sara}|2026-12-16`));
    expect(b.cells.get('open|2026-12-15')).not.toBe(a.cells.get(`${lena}|2026-12-15`));
  });

  test('a cell changes when only the violations of its shift change', () => {
    const shift = testShift({ id: testId(1), assigneeMemberId: lena, date: '2026-12-15' });
    const a = groupShifts(testView({ shifts: [shift] }));
    const b = groupShifts(
      testView({
        shifts: [
          {
            ...shift,
            violations: [
              {
                code: 'OVERLAP',
                severity: 'hard',
                limit: null,
                actual: null,
                conflictingShiftId: null,
              },
            ],
          },
        ],
      }),
    );
    expect(b.cells.get(`${lena}|2026-12-15`)).not.toBe(a.cells.get(`${lena}|2026-12-15`));
  });
});

describe('group cache', () => {
  test('separate caches do not share cells', () => {
    const view = testView({
      shifts: [testShift({ id: testId(1), assigneeMemberId: lena, date: '2026-12-15' })],
    });
    const a = groupShifts(view, createGroupCache());
    const b = groupShifts(
      { ...view, shifts: view.shifts.map((s) => ({ ...s })) },
      createGroupCache(),
    );
    expect(b.cells.get(`${lena}|2026-12-15`)).not.toBe(a.cells.get(`${lena}|2026-12-15`));
  });
});

describe('gridRows', () => {
  test('puts the open row first and sorts the roster by name', () => {
    const rows = gridRows(
      testView({
        roster: [
          testRoster({ memberId: sara, firstName: 'Sara', lastName: 'Becker' }),
          testRoster({ memberId: lena, firstName: 'Lena', lastName: 'Hoffmann' }),
        ],
      }),
      'Open',
    );
    expect(rows.map((row) => row.name)).toEqual(['Open', 'Lena Hoffmann', 'Sara Becker']);
    expect(rows[0]?.memberId).toBeNull();
  });

  test('keeps inactive members only while they hold shifts in range', () => {
    const view = testView({
      roster: [
        testRoster({ memberId: sara, firstName: 'Sara', lastName: 'Becker', active: false }),
        testRoster({ memberId: lena, firstName: 'Lena', lastName: 'Hoffmann', active: false }),
      ],
      shifts: [testShift({ id: testId(1), assigneeMemberId: sara, date: '2026-12-15' })],
    });
    expect(gridRows(view, 'Open').map((row) => row.memberId)).toEqual([null, sara]);
  });
});
