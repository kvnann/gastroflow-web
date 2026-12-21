import { describe, expect, test } from 'vitest';
import { testId } from '@/test/fixtures';
import { testLine } from '@/test/payroll';
import { filterLines } from './warning-filter';
import { payrollSearch } from './search';

const clean = testLine();
const pending = testLine({ warnings: [{ code: 'UNPLANNED_PENDING', details: { minutes: 30 } }] });
const open = testLine({ warnings: [{ code: 'OPEN_ENTRY', details: { dates: ['2026-11-03'] } }] });

describe('filterLines', () => {
  test('null keeps every row, any keeps rows with a warning, a code keeps that code only', () => {
    const lines = [clean, pending, open];
    expect(filterLines(lines, null)).toHaveLength(3);
    expect(filterLines(lines, 'any')).toEqual([pending, open]);
    expect(filterLines(lines, 'UNPLANNED_PENDING')).toEqual([pending]);
  });
});

describe('payrollSearch', () => {
  test('keeps valid values and drops malformed ones', () => {
    expect(payrollSearch({ month: '2026-11', warning: 'any', run: testId(5) })).toEqual({
      month: '2026-11',
      warning: 'any',
      run: testId(5),
    });
    expect(payrollSearch({ month: '2026-13', warning: 'NOPE', run: 'x' })).toEqual({});
  });
});
