import { endpoints, type PayrollSummary } from '@kvnann/gastroflow-contracts';
import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, test } from 'vitest';
import { secondStoreId, storeId, storePath, testId } from '@/test/fixtures';
import { endpointUrl } from '@/test/msw';
import { paul, testRunList, okPayrollRuns } from '@/test/payroll';
import { renderPayroll } from '@/test/payroll-page';
import { location } from '@/test/render';
import { t } from '@/test/translate';

const summary: PayrollSummary = {
  month: '2026-11',
  stores: [
    { storeId, storeName: 'Stammhaus', runId: testId(700), status: 'finalized', monthLocked: true },
    { storeId: secondStoreId, storeName: 'Altstadt', runId: null, status: null, monthLocked: true },
  ],
  members: [
    {
      memberId: paul,
      homeStoreId: storeId,
      grossCents: 61800,
      paidMinutes: 3000,
      creditMinutes: 0,
      targetMinutes: null,
      countedMinutes: 3000,
      differenceMinutes: null,
      storeGross: [
        { storeId, grossCents: 30900 },
        { storeId: secondStoreId, grossCents: 30900 },
      ],
      warnings: [{ code: 'MINIJOB_CAP_EXCEEDED', details: { grossCents: 61800, capCents: 53600 } }],
      member: { firstName: 'Paul', lastName: 'Becker', personnelNumber: 102 },
    },
  ],
  totals: { grossCents: 61800, paidMinutes: 3000, creditMinutes: 0 },
};

const handler = http.get(endpointUrl(endpoints.payrollSummary.get), () =>
  HttpResponse.json(summary),
);

describe('summary view', () => {
  test('the owner sees a member across stores, the cap warning and stores without a run', async () => {
    renderPayroll({ route: storePath('payroll/summary?month=2026-11'), handlers: [handler] });
    const row = (await screen.findByText(/Paul Becker/)).closest('tr') as HTMLElement;
    expect(within(row).getAllByText(/618,00\s€/).length).toBeGreaterThan(0);
    expect(within(row).getAllByText(/309,00\s€/)).toHaveLength(2);
    expect(within(row).getByText(/Grenze 536,00\s€/)).toBeVisible();
    expect(screen.getByText(new RegExp(t('app:payroll.noRunStore')))).toBeVisible();
  });

  test('a manager is redirected to the runs', async () => {
    renderPayroll({
      route: storePath('payroll/summary?month=2026-11'),
      manager: 'edit',
      handlers: [handler, ...okPayrollRuns(testRunList())],
    });
    await waitFor(() => {
      expect(location()).toBe(storePath('payroll'));
    });
  });
});
