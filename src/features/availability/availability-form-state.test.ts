import { describe, expect, test } from 'vitest';
import {
  addRange,
  copyPreviousWeek,
  copyToAll,
  initialDays,
  nextRange,
  setKind,
  toRequest,
} from './availability-form-state';

const period = { from: '2026-12-14', to: '2026-12-27' };

describe('availability form state', () => {
  test('starts as unavailable for every date of the period', () => {
    const days = initialDays(period);
    expect(days).toHaveLength(14);
    expect(days.every((day) => day.kind === 'unavailable' && day.ranges.length === 0)).toBe(true);
  });

  test('takes over stored answers', () => {
    const days = initialDays(period, [
      { kind: 'available', date: '2026-12-15', ranges: [{ startTime: '10:00', endTime: '14:00' }] },
      { kind: 'vacation', date: '2026-12-16' },
    ]);
    expect(days[1]).toEqual({
      date: '2026-12-15',
      kind: 'available',
      ranges: [{ startTime: '10:00', endTime: '14:00' }],
    });
    expect(days[2]?.kind).toBe('vacation');
  });

  test('copy previous week copies kinds and ranges by weekday', () => {
    let days = initialDays(period);
    days = setKind(days, '2026-12-14', 'vacation');
    days = addRange(days, '2026-12-15', { startTime: '08:00', endTime: '12:00' }) ?? days;
    const copied = copyPreviousWeek(days, '2026-12-21');
    expect(copied.find((day) => day.date === '2026-12-21')?.kind).toBe('vacation');
    expect(copied.find((day) => day.date === '2026-12-22')).toEqual({
      date: '2026-12-22',
      kind: 'available',
      ranges: [{ startTime: '08:00', endTime: '12:00' }],
    });
    expect(copied.find((day) => day.date === '2026-12-14')).toEqual(days[0]);
  });

  test('copy to all gives every day the same answer', () => {
    const days = copyToAll(setKind(initialDays(period), '2026-12-14', 'vacation'), '2026-12-14');
    expect(days.every((day) => day.kind === 'vacation')).toBe(true);
  });

  test('a fourth range is refused', () => {
    let days = initialDays(period);
    const ranges = [
      { startTime: '06:00', endTime: '08:00' },
      { startTime: '09:00', endTime: '11:00' },
      { startTime: '12:00', endTime: '14:00' },
    ];
    for (const range of ranges) days = addRange(days, '2026-12-14', range) ?? days;
    expect(days[0]?.ranges).toHaveLength(3);
    expect(addRange(days, '2026-12-14', { startTime: '15:00', endTime: '17:00' })).toBeNull();
  });

  test('an overlapping range is refused', () => {
    const days = addRange(initialDays(period), '2026-12-14', {
      startTime: '09:00',
      endTime: '13:00',
    });
    expect(
      days && addRange(days, '2026-12-14', { startTime: '12:00', endTime: '15:00' }),
    ).toBeNull();
  });

  test('the next range follows the last one', () => {
    expect(nextRange([])).toEqual({ startTime: '09:00', endTime: '17:00' });
    expect(nextRange([{ startTime: '09:00', endTime: '12:00' }])).toEqual({
      startTime: '12:00',
      endTime: '14:00',
    });
  });

  test('toRequest lists each date once and sends no ranges for a whole day', () => {
    let days = initialDays(period);
    days = setKind(days, '2026-12-14', 'available');
    days = setKind(days, '2026-12-15', 'vacation');
    const body = toRequest(days, '  ', 3);
    expect(body.days).toHaveLength(14);
    expect(new Set(body.days.map((day) => day.date)).size).toBe(14);
    expect(body.days[0]).toEqual({ kind: 'available', date: '2026-12-14', ranges: [] });
    expect(body.days[1]).toEqual({ kind: 'vacation', date: '2026-12-15' });
    expect(body.note).toBeNull();
    expect(body.version).toBe(3);
  });
});
