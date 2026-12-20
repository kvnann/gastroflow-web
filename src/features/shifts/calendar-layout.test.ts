import { tokens } from '@kvnann/gastroflow-ui-tokens';
import { describe, expect, test } from 'vitest';
import {
  emptyDayLabel,
  isWeekPublished,
  personColor,
  personColorIndex,
  shiftTone,
  shiftsByDay,
} from './calendar-layout';

const shift = (date: string, startTime: string, endTime: string, id = `${date}-${startTime}`) => ({
  id,
  date,
  startTime,
  endTime,
});

describe('shiftsByDay', () => {
  test('returns the seven days of the week, Monday first', () => {
    const days = shiftsByDay('2026-12-14', []);
    expect(days.map((day) => day.date)).toEqual([
      '2026-12-14',
      '2026-12-15',
      '2026-12-16',
      '2026-12-17',
      '2026-12-18',
      '2026-12-19',
      '2026-12-20',
    ]);
    expect(days.every((day) => day.shifts.length === 0)).toBe(true);
  });

  test('orders a day by start time and puts the longer shift first on a tie', () => {
    const days = shiftsByDay('2026-12-14', [
      shift('2026-12-14', '17:00', '21:00', 'late'),
      shift('2026-12-14', '09:00', '13:00', 'short'),
      shift('2026-12-14', '09:00', '17:00', 'long'),
      shift('2026-12-15', '08:00', '12:00', 'other-day'),
    ]);
    expect(days[0]?.shifts.map((entry) => entry.id)).toEqual(['long', 'short', 'late']);
    expect(days[1]?.shifts.map((entry) => entry.id)).toEqual(['other-day']);
  });

  test('treats a shift past midnight as the longer one', () => {
    const days = shiftsByDay('2026-12-14', [
      shift('2026-12-14', '22:00', '06:00', 'night'),
      shift('2026-12-14', '22:00', '23:00', 'evening'),
    ]);
    expect(days[0]?.shifts.map((entry) => entry.id)).toEqual(['night', 'evening']);
  });
});

describe('personColorIndex', () => {
  test('is stable for the same id and inside the palette', () => {
    const index = personColorIndex('0195f3a0-7b1c-7d2e-8f3a-000000000401', 8);
    expect(index).toBe(personColorIndex('0195f3a0-7b1c-7d2e-8f3a-000000000401', 8));
    expect(index).toBeGreaterThanOrEqual(0);
    expect(index).toBeLessThan(8);
  });

  test('spreads two similar ids apart', () => {
    expect(personColorIndex('member-1', 8)).not.toBe(personColorIndex('member-2', 8));
  });

  test('personColor picks a colour of the token palette', () => {
    expect(Object.values(tokens.person)).toContain(personColor('member-1'));
  });
});

describe('isWeekPublished', () => {
  test('is true only for a published plan of that week', () => {
    const plans = [
      { weekStart: '2026-12-14', status: 'published' as const },
      { weekStart: '2026-12-21', status: 'draft' as const },
    ];
    expect(isWeekPublished(plans, '2026-12-14')).toBe(true);
    expect(isWeekPublished(plans, '2026-12-21')).toBe(false);
    expect(isWeekPublished(plans, '2026-12-28')).toBe(false);
  });
});

describe('emptyDayLabel', () => {
  test('says not published for a coming day of an unpublished week', () => {
    expect(emptyDayLabel('2026-12-15', '2026-12-14', false)).toBe('notPublished');
  });

  test('says no work for a past day or a published week', () => {
    expect(emptyDayLabel('2026-12-13', '2026-12-14', false)).toBe('noWork');
    expect(emptyDayLabel('2026-12-15', '2026-12-14', true)).toBe('noWork');
  });
});

describe('shiftTone', () => {
  test('distinguishes own, open and other shifts', () => {
    expect(shiftTone({ assigneeMemberId: 'me' }, 'me')).toBe('own');
    expect(shiftTone({ assigneeMemberId: null }, 'me')).toBe('open');
    expect(shiftTone({ assigneeMemberId: 'other' }, 'me')).toBe('other');
    expect(shiftTone({ assigneeMemberId: 'other' }, null)).toBe('other');
  });
});
