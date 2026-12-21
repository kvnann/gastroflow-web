import { screen } from '@testing-library/react';
import { describe, expect, test } from 'vitest';
import { testId } from '@/test/fixtures';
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
      .map((query) => query.queryKey);
    // Every key of the page, not only the payroll ones.
    expect(keys.length).toBeGreaterThanOrEqual(2);
    // A key part is a uuid or a plain word; amounts, URLs and names would not match.
    const plain = /^([a-z]+(-[a-z]+)*|[0-9a-f]{8}-[0-9a-f-]{27})?$/;
    for (const key of keys) {
      for (const part of key) {
        if (typeof part === 'string') expect([part, plain.test(part)]).toEqual([part, true]);
        else {
          for (const value of Object.values(part as Record<string, unknown>)) {
            expect(typeof value === 'boolean' || /^(\d{4}-\d{2})?$/.test(String(value))).toBe(true);
          }
        }
      }
    }
  });
});
