import { describe, expect, test } from 'vitest';
import { defaultMyShiftsRange, myShiftsWindow } from './my-shifts-range';

describe('myShiftsWindow', () => {
  test('a single day gives its week', () => {
    const window = myShiftsWindow('2026-12-16', '2026-12-16');
    expect(window.weeks).toEqual(['2026-12-14']);
    expect(window.range).toEqual({ from: '2026-12-14', to: '2026-12-20' });
    expect(window.clamped).toBe(false);
  });

  test('a range across weeks gives every week it touches', () => {
    const window = myShiftsWindow('2026-12-16', '2026-12-29');
    expect(window.weeks).toEqual(['2026-12-14', '2026-12-21', '2026-12-28']);
    expect(window.range).toEqual({ from: '2026-12-14', to: '2027-01-03' });
    expect(window.clamped).toBe(false);
  });

  test('a to before from counts as from', () => {
    const window = myShiftsWindow('2026-12-16', '2026-12-01');
    expect(window.weeks).toEqual(['2026-12-14']);
    expect(window.range).toEqual({ from: '2026-12-14', to: '2026-12-20' });
  });

  test('more than thirteen weeks are cut at the end', () => {
    const window = myShiftsWindow('2026-01-05', '2026-12-31');
    expect(window.weeks).toHaveLength(13);
    expect(window.weeks[0]).toBe('2026-01-05');
    expect(window.weeks[12]).toBe('2026-03-30');
    expect(window.range).toEqual({ from: '2026-01-05', to: '2026-04-05' });
    expect(window.clamped).toBe(true);
  });

  test('exactly thirteen weeks are not clamped', () => {
    const window = myShiftsWindow('2026-01-05', '2026-04-05');
    expect(window.weeks).toHaveLength(13);
    expect(window.clamped).toBe(false);
  });

  test('crosses the year boundary', () => {
    const window = myShiftsWindow('2026-12-30', '2027-01-05');
    expect(window.weeks).toEqual(['2026-12-28', '2027-01-04']);
    expect(window.range).toEqual({ from: '2026-12-28', to: '2027-01-10' });
  });
});

describe('defaultMyShiftsRange', () => {
  test('starts today and spans four weeks', () => {
    expect(defaultMyShiftsRange('2026-12-15')).toEqual({ from: '2026-12-15', to: '2027-01-11' });
  });
});
