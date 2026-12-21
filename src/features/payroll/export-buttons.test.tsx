import { endpoints } from '@kvnann/gastroflow-contracts';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { testId } from '@/test/fixtures';
import { endpointUrl } from '@/test/msw';
import {
  lena,
  okPayrollRuns,
  testDetail,
  testPayrollSettings,
  testRun,
  testRunList,
} from '@/test/payroll';
import { renderPayroll } from '@/test/payroll-page';
import { t } from '@/test/translate';
import { downloadUrl } from './download';

vi.mock('./download', () => ({ downloadUrl: vi.fn() }));

const finalized = testRun({ status: 'finalized', finalizedAt: '2026-12-03T08:00:00.000Z' });
const exportRow = {
  id: testId(800),
  runId: finalized.id,
  format: 'csv',
  fileName: 'lohnlauf-2026-11-stammhaus.csv',
  byteSize: 10,
  sha256: 'a'.repeat(64),
  createdAt: '2026-12-03T09:00:00.000Z',
  createdBy: { memberId: testId(900), name: 'Jonas Weber' },
};

function setup(
  props: { run?: typeof finalized; confirmed?: boolean } = {},
  create: () => Response = () => HttpResponse.json(exportRow, { status: 201 }),
) {
  const run = props.run ?? finalized;
  return renderPayroll({
    handlers: [
      ...okPayrollRuns(testRunList({ runs: [run] }), [testDetail(run)]),
      http.get(endpointUrl(endpoints.payrollSettings.get), () =>
        HttpResponse.json(
          testPayrollSettings({
            confirmedAt: props.confirmed === false ? null : '2026-12-01T10:00:00.000Z',
          }),
        ),
      ),
      http.post(endpointUrl(endpoints.payrollExports.create), create),
      http.post(endpointUrl(endpoints.payrollExports.download), () =>
        HttpResponse.json({
          url: 'https://files.test/secret?sig=abc',
          expiresAt: '2026-12-03T09:01:00.000Z',
        }),
      ),
    ],
  });
}

beforeEach(() => {
  vi.mocked(downloadUrl).mockClear();
});

describe('ExportButtons', () => {
  test('DATEV is disabled until the settings are confirmed; the notice shows in both states', async () => {
    const { unmount } = setup({ confirmed: false });
    const datev = await screen.findByRole('button', { name: /DATEV/ });
    await waitFor(() => {
      expect(datev).toBeDisabled();
    });
    expect(screen.getByText(/nicht von DATEV zertifiziert/)).toBeVisible();
    expect(screen.getByText(/Testimport/)).toBeVisible();
    expect(screen.getByRole('link', { name: t('app:payroll.exports.toSettings') })).toBeVisible();
    unmount();
    setup({ confirmed: true });
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /DATEV/ })).toBeEnabled();
    });
    expect(screen.getByText(/nicht von DATEV zertifiziert/)).toBeVisible();
  });

  test('a download creates the export, asks for the URL, opens it and keeps it out of the cache', async () => {
    const user = userEvent.setup();
    const { queryClient } = setup();
    await user.click(await screen.findByRole('button', { name: /CSV/ }));
    await waitFor(() => {
      expect(downloadUrl).toHaveBeenCalledWith(
        'https://files.test/secret?sig=abc',
        'lohnlauf-2026-11-stammhaus.csv',
      );
    });
    const cached = JSON.stringify([
      ...queryClient
        .getQueryCache()
        .getAll()
        .map((query) => [query.queryKey, query.state.data]),
      ...queryClient
        .getMutationCache()
        .getAll()
        .map((mutation) => mutation.state.data),
    ]);
    expect(cached).not.toContain('secret');
  });

  test('a stale run asks before it exports', async () => {
    const user = userEvent.setup();
    setup({ run: { ...finalized, stale: true } });
    await user.click(await screen.findByRole('button', { name: /CSV/ }));
    expect(downloadUrl).not.toHaveBeenCalled();
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/veraltet/)).toBeVisible();
    await user.click(
      within(dialog).getByRole('button', { name: t('app:payroll.exports.staleConfirm') }),
    );
    await waitFor(() => {
      expect(downloadUrl).toHaveBeenCalled();
    });
  });

  test('a missing personnel number names the workers and links to the settings', async () => {
    const user = userEvent.setup();
    setup({}, () =>
      HttpResponse.json(
        { code: 'PAYROLL_PERSONNEL_NUMBER_MISSING', message: 'x', details: { memberIds: [lena] } },
        { status: 422 },
      ),
    );
    await user.click(await screen.findByRole('button', { name: /DATEV/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Lena Hoffmann/);
    expect(
      screen.getAllByRole('link', { name: t('app:payroll.exports.toSettings') }).length,
    ).toBeGreaterThan(0);
  });
});
