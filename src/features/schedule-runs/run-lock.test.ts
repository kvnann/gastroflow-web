import { describe, expect, test } from 'vitest';
import { isLockedByRun } from './run-lock';

const run = { status: 'running', from: '2026-12-21', to: '2027-01-03' } as const;

describe('isLockedByRun', () => {
  test('locks the days inside the range of a running or queued run', () => {
    expect(isLockedByRun('2026-12-21', run)).toBe(true);
    expect(isLockedByRun('2027-01-03', run)).toBe(true);
    expect(isLockedByRun('2026-12-25', { ...run, status: 'queued' })).toBe(true);
  });

  test('does not lock the day after the range', () => {
    expect(isLockedByRun('2027-01-04', run)).toBe(false);
    expect(isLockedByRun('2026-12-20', run)).toBe(false);
  });

  test('does not lock for finished runs or without a run', () => {
    expect(isLockedByRun('2026-12-25', { ...run, status: 'succeeded' })).toBe(false);
    expect(isLockedByRun('2026-12-25', null)).toBe(false);
    expect(isLockedByRun('2026-12-25', undefined)).toBe(false);
  });
});
