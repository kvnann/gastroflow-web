import { endpoints } from '@kvnann/gastroflow-contracts';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, test, vi } from 'vitest';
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
import { downloadUrl } from './download';

vi.mock('./download', () => ({ downloadUrl: vi.fn() }));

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

  test('a warning code the client does not know is dropped by the contract', async () => {
    const user = userEvent.setup();
    const run = testRun();
    const detail = testDetail(run);
    const line = {
      ...detail.lines[0],
      warnings: [
        { code: 'UNPLANNED_PENDING', details: { minutes: 30 } },
        { code: 'BRAND_NEW', details: null },
      ],
    };
    renderPayroll({
      handlers: [
        settings,
        http.get(endpointUrl(endpoints.payrollRuns.list), () =>
          HttpResponse.json(testRunList({ runs: [run] })),
        ),
        http.get(endpointUrl(endpoints.payrollRuns.get), () =>
          HttpResponse.json({ ...detail, lines: [line] }),
        ),
      ],
    });
    await user.click(await screen.findByRole('button', { name: /Details/ }));
    const warnings = screen.getByRole('region', { name: t('app:payroll.warningsTitle') });
    expect(within(warnings).getAllByRole('listitem')).toHaveLength(1);
    expect(screen.queryByText(/BRAND_NEW/)).toBeNull();
  });

  test('a store without surcharge rules says so and links to the surcharges tab', async () => {
    const run = testRun({ surchargeRulesSet: false });
    renderPayroll({
      handlers: [settings, ...okPayrollRuns(testRunList({ runs: [run] }), [testDetail(run)])],
    });
    const note = await screen.findByRole('note');
    expect(note).toHaveTextContent(t('app:payroll.noRulesNotice'));
    expect(within(note).getByRole('link', { name: t('app:payroll.surcharges') })).toBeVisible();
  });

  test('a correction draft is labelled and the finalized run stays visible with its exports', async () => {
    const user = userEvent.setup();
    const valid = testRun({ id: testId(701), status: 'finalized' });
    const draft = testRun({ id: testId(702), supersedesRunId: valid.id });
    renderPayroll({
      handlers: [
        settings,
        http.get(endpointUrl(endpoints.payrollExports.list), () => HttpResponse.json([])),
        ...okPayrollRuns(testRunList({ runs: [draft, valid] }), [
          testDetail(draft),
          testDetail(valid),
        ]),
      ],
    });
    const aside = await screen.findByRole('region', { name: t('app:payroll.validRun.title') });
    expect(within(aside).getByRole('button', { name: /CSV/ })).toBeVisible();
    expect(
      await screen.findByText(t('app:payroll.correctionDraft'), { exact: false }),
    ).toBeVisible();
    await user.click(within(aside).getByRole('button', { name: t('app:payroll.historyOpen') }));
    await waitFor(() => {
      expect(location()).toContain(`run=${valid.id}`);
    });
  });

  test('a correction run of a valid finalized run asks first', async () => {
    const user = userEvent.setup();
    let calculated = 0;
    const valid = testRun({ status: 'finalized' });
    renderPayroll({
      handlers: [
        settings,
        http.get(endpointUrl(endpoints.payrollExports.list), () => HttpResponse.json([])),
        ...okPayrollRuns(testRunList({ runs: [valid] }), [testDetail(valid)]),
        http.post(endpointUrl(endpoints.payrollRuns.calculate), () => {
          calculated += 1;
          return HttpResponse.json(testDetail(valid), { status: 201 });
        }),
      ],
    });
    await user.click(await screen.findByRole('button', { name: t('payroll:actions.correction') }));
    const dialog = await screen.findByRole('dialog');
    expect(calculated).toBe(0);
    await user.click(within(dialog).getByRole('button', { name: t('common:cancel') }));
    expect(calculated).toBe(0);
    await user.click(screen.getByRole('button', { name: t('payroll:actions.correction') }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: t('payroll:actions.correction'),
      }),
    );
    await waitFor(() => {
      expect(calculated).toBe(1);
    });
  });

  test('view-only users can only download exports that exist', async () => {
    const user = userEvent.setup();
    const run = testRun({ status: 'finalized' });
    const creates: unknown[] = [];
    renderPayroll({
      manager: 'view',
      handlers: [
        settings,
        http.get(endpointUrl(endpoints.payrollExports.list), () =>
          HttpResponse.json([
            {
              id: testId(800),
              runId: run.id,
              format: 'csv',
              fileName: 'lohnlauf-2026-11-x.csv',
              byteSize: 5,
              sha256: 'a'.repeat(64),
              createdAt: '2026-12-03T09:00:00.000Z',
              createdBy: { memberId: testId(900), name: 'Jonas Weber' },
            },
          ]),
        ),
        http.post(endpointUrl(endpoints.payrollExports.create), () => {
          creates.push(1);
          return HttpResponse.json({}, { status: 403 });
        }),
        http.post(endpointUrl(endpoints.payrollExports.download), () =>
          HttpResponse.json({ url: 'https://files.test/x', expiresAt: '2026-12-03T09:01:00.000Z' }),
        ),
        ...okPayrollRuns(testRunList({ runs: [run] }), [testDetail(run)]),
      ],
    });
    const csv = await screen.findByRole('button', { name: /CSV/ });
    await waitFor(() => {
      expect(csv).toBeEnabled();
    });
    expect(screen.getByRole('button', { name: /PDF/ })).toBeDisabled();
    expect(screen.getByText(t('app:payroll.exports.viewOnly'))).toBeVisible();
    await user.click(csv);
    await waitFor(() => {
      expect(downloadUrl).toHaveBeenCalledWith('https://files.test/x', 'lohnlauf-2026-11-x.csv');
    });
    expect(creates).toHaveLength(0);
  });
});
