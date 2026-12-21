import { endpoints } from '@kvnann/gastroflow-contracts';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, test } from 'vitest';
import { storeId, testId } from '@/test/fixtures';
import { endpointUrl } from '@/test/msw';
import {
  okPayrollRuns,
  testDetail,
  testPayrollSettings,
  testRun,
  testRunList,
} from '@/test/payroll';
import { renderPayroll } from '@/test/payroll-page';
import { location } from '@/test/render';
import { t } from '@/test/translate';

const settings = http.get(endpointUrl(endpoints.payrollSettings.get), () =>
  HttpResponse.json(testPayrollSettings()),
);

describe('payroll run page', () => {
  test('a stale finalized run shows the banner and a correction run replaces it with a draft', async () => {
    const user = userEvent.setup();
    const old = testRun({ id: testId(701), status: 'finalized', stale: true });
    const draft = testRun({ id: testId(702), status: 'draft', supersedesRunId: old.id });
    let corrected = false;
    renderPayroll({
      handlers: [
        settings,
        http.get(endpointUrl(endpoints.payrollRuns.list), () =>
          HttpResponse.json(testRunList({ runs: corrected ? [draft] : [old] })),
        ),
        http.get(endpointUrl(endpoints.payrollRuns.get), ({ params }) =>
          HttpResponse.json(testDetail(params.runId === old.id ? old : draft)),
        ),
        http.post(endpointUrl(endpoints.payrollRuns.calculate), () => {
          corrected = true;
          return HttpResponse.json(testDetail(draft), { status: 201 });
        }),
      ],
    });
    expect(await screen.findByText(t('app:payroll.stale.title'))).toBeVisible();
    await user.click(screen.getByRole('button', { name: t('payroll:actions.correction') }));
    expect(
      await screen.findByRole('button', { name: t('payroll:actions.finalize') }),
    ).toBeVisible();
    expect(screen.queryByText(t('app:payroll.stale.title'))).toBeNull();
  });

  test('a superseded run is listed as history and opens read-only', async () => {
    const user = userEvent.setup();
    const old = testRun({
      id: testId(701),
      status: 'superseded',
      finalizedAt: '2026-12-03T08:00:00.000Z',
      finalizedBy: { memberId: testId(900), name: 'Jonas Weber' },
    });
    const current = testRun({ id: testId(702), status: 'finalized', supersedesRunId: old.id });
    renderPayroll({
      handlers: [
        settings,
        ...okPayrollRuns(testRunList({ runs: [current, old] }), [
          testDetail(current),
          testDetail(old),
        ]),
      ],
    });
    const history = await screen.findByRole('region', { name: t('app:payroll.historyTitle') });
    await user.click(within(history).getByRole('button', { name: t('app:payroll.historyOpen') }));
    await waitFor(() => {
      expect(location()).toContain(`run=${old.id}`);
    });
    expect(await screen.findByText(t('app:payroll.historyReadOnly'))).toBeVisible();
    expect(screen.queryByRole('button', { name: t('payroll:actions.correction') })).toBeNull();
  });

  test('an open month shows the lock date and no calculate button', async () => {
    renderPayroll({
      route: `/b/${testId(1)}/s/${storeId}/payroll?month=2026-12`,
      handlers: [settings, ...okPayrollRuns(testRunList({ month: '2026-12', monthLocked: false }))],
    });
    expect(await screen.findByText(/31\.12\.2026, 24:00/)).toBeVisible();
    expect(screen.queryByRole('button', { name: t('payroll:actions.calculate') })).toBeNull();
  });

  test('a manager with view only sees the run without actions', async () => {
    renderPayroll({
      manager: 'view',
      handlers: [settings, ...okPayrollRuns(testRunList({ runs: [testRun()] }), [testDetail()])],
    });
    expect(await screen.findByText(/Lena Hoffmann/)).toBeVisible();
    expect(screen.queryByRole('button', { name: t('payroll:actions.finalize') })).toBeNull();
    expect(screen.queryByRole('button', { name: t('payroll:actions.recalculate') })).toBeNull();
  });

  test('calculating a locked month without a run creates the draft', async () => {
    const user = userEvent.setup();
    let created = false;
    const draft = testRun();
    renderPayroll({
      handlers: [
        settings,
        http.get(endpointUrl(endpoints.payrollRuns.list), () =>
          HttpResponse.json(testRunList({ runs: created ? [draft] : [] })),
        ),
        http.get(endpointUrl(endpoints.payrollRuns.get), () =>
          HttpResponse.json(testDetail(draft)),
        ),
        http.post(endpointUrl(endpoints.payrollRuns.calculate), async ({ request }) => {
          expect(await request.json()).toEqual({ month: '2026-11' });
          created = true;
          return HttpResponse.json(testDetail(draft), { status: 201 });
        }),
      ],
    });
    await user.click(await screen.findByRole('button', { name: t('payroll:actions.calculate') }));
    expect(await screen.findByText(/Lena Hoffmann/)).toBeVisible();
  });
});
