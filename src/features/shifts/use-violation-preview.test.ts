import { describe, expect, test } from 'vitest';
import { testId } from '@/test/fixtures';
import { testExternalShift, testRoster, testShift, testView } from '@/test/shifts';
import { previewViolations, toLaborShift } from './use-violation-preview';

const paul = testId(403);

const early = testShift({
  id: testId(5),
  date: '2026-12-14',
  startTime: '06:00',
  endTime: '12:00',
  plannedBreakMinutes: 30,
  assigneeMemberId: null,
});

describe('previewViolations', () => {
  test('flags rest against a shift in another store', () => {
    const view = testView({
      roster: [testRoster({ memberId: paul })],
      externalShifts: [
        testExternalShift({
          id: testId(6),
          memberId: paul,
          date: '2026-12-14',
          startTime: '18:00',
          endTime: '02:00',
        }),
      ],
    });
    const codes = previewViolations(
      view,
      { shift: early, date: '2026-12-15', assigneeMemberId: paul },
      'DE',
    ).map((violation) => violation.code);
    expect(codes).toContain('REST_PERIOD');
  });

  test('is empty for the open row', () => {
    const view = testView({ roster: [testRoster({ memberId: paul })] });
    expect(
      previewViolations(view, { shift: early, date: '2026-12-15', assigneeMemberId: null }, 'DE'),
    ).toEqual([]);
  });

  test('ignores the moved shift itself among the loaded shifts', () => {
    const view = testView({
      roster: [testRoster({ memberId: paul })],
      shifts: [{ ...early, assigneeMemberId: paul }],
    });
    expect(
      previewViolations(view, { shift: early, date: '2026-12-14', assigneeMemberId: paul }, 'DE'),
    ).toEqual([]);
  });

  test('flags an overlap with another shift of the person', () => {
    const view = testView({
      roster: [testRoster({ memberId: paul })],
      shifts: [
        testShift({
          id: testId(7),
          date: '2026-12-15',
          startTime: '10:00',
          endTime: '14:00',
          assigneeMemberId: paul,
        }),
      ],
    });
    const codes = previewViolations(
      view,
      { shift: early, date: '2026-12-15', assigneeMemberId: paul },
      'DE',
    ).map((violation) => violation.code);
    expect(codes).toContain('OVERLAP');
  });

  test('applies the minor rules from the roster birth date', () => {
    const view = testView({
      roster: [testRoster({ memberId: paul, birthDate: '2010-05-01' })],
    });
    const night = { ...early, startTime: '20:00', endTime: '23:00' };
    const codes = previewViolations(
      view,
      { shift: night, date: '2026-12-15', assigneeMemberId: paul },
      'DE',
    ).map((violation) => violation.code);
    expect(codes).toContain('MINOR_NIGHT');
  });

  test('returns nothing for a country without rules', () => {
    const view = testView({ roster: [testRoster({ memberId: paul })] });
    expect(
      previewViolations(view, { shift: early, date: '2026-12-15', assigneeMemberId: paul }, 'ZZ'),
    ).toEqual([]);
  });
});

describe('toLaborShift', () => {
  test('carries the zone and rest period', () => {
    expect(toLaborShift(early, 'Europe/Berlin', 660)).toMatchObject({
      id: early.id,
      date: '2026-12-14',
      startTime: '06:00',
      timeZone: 'Europe/Berlin',
      restMinutes: 660,
    });
  });
});
