import { screen } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { businessId, storeId, testId } from '@/test/fixtures';
import { okPayrollRuns, testDetail, testRun, testRunList } from '@/test/payroll';
import { renderPayroll } from '@/test/payroll-page';

describe('payroll privacy', () => {
  test('every cached key holds ids, the month and run ids only', async () => {
    const run = testRun({ id: testId(700) });
    const { queryClient } = renderPayroll({
      handlers: okPayrollRuns(testRunList({ runs: [run] }), [testDetail({ id: run.id })]),
    });
    await screen.findByText(/Lena Hoffmann/);
    const keys = queryClient
      .getQueryCache()
      .getAll()
      .map((query) => query.queryKey)
      .filter((key) => String(key[2]).startsWith('payroll'));
    expect(keys.length).toBeGreaterThanOrEqual(2);
    const allowed = new Set(['', businessId, storeId, run.id, 'payroll-runs', 'payroll-run']);
    for (const key of keys) {
      for (const part of key) {
        if (typeof part === 'string') expect(allowed.has(part)).toBe(true);
        else expect([{ month: '2026-11' }, { month: '' }]).toContainEqual(part);
      }
    }
  });
});
