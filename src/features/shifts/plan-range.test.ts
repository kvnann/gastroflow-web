import { describe, expect, test } from 'vitest';
import { defaultRange, moveRange, normalizeRange } from './plan-range';

describe('plan range', () => {
  test('the default range is four weeks from the Monday of today', () => {
    expect(defaultRange('2026-12-16')).toEqual({ from: '2026-12-14', to: '2027-01-10' });
  });

  test('a range snaps to whole weeks', () => {
    expect(normalizeRange({ from: '2026-12-16', to: '2026-12-30' }, '2026-12-16')).toEqual({
      from: '2026-12-14',
      to: '2027-01-03',
    });
  });

  test('a range is clamped to 42 days', () => {
    expect(normalizeRange({ from: '2026-01-05', to: '2026-12-31' }, '2026-12-16')).toEqual({
      from: '2026-01-05',
      to: '2026-02-15',
    });
  });

  test('missing or reversed values fall back', () => {
    expect(normalizeRange({}, '2026-12-16')).toEqual(defaultRange('2026-12-16'));
    expect(normalizeRange({ from: '2026-12-21', to: '2026-12-01' }, '2026-12-16')).toEqual({
      from: '2026-12-21',
      to: '2026-12-27',
    });
  });

  test('moving shifts both ends by whole weeks', () => {
    expect(moveRange({ from: '2026-12-14', to: '2027-01-10' }, 1)).toEqual({
      from: '2026-12-21',
      to: '2027-01-17',
    });
  });
});
