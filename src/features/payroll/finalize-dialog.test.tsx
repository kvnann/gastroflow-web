import { endpoints } from '@kvnann/gastroflow-contracts';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, test, vi } from 'vitest';
import { AppProviders } from '@/app-providers';
import { businessId, storeId } from '@/test/fixtures';
import { endpointUrl, server } from '@/test/msw';
import { testLine, testRun } from '@/test/payroll';
import { renderWithProviders } from '@/test/render';
import { t } from '@/test/translate';
import { FinalizeDialog } from './finalize-dialog';

const lines = [
  testLine({
    warnings: [
      { code: 'UNPLANNED_PENDING', details: { minutes: 30 } },
      { code: 'OPEN_ENTRY', details: { dates: ['2026-11-03'] } },
    ],
  }),
  testLine({ warnings: [{ code: 'UNPLANNED_PENDING', details: { minutes: 60 } }] }),
];
const run = testRun({ version: 4, lineCount: 2, warningCount: 3 });

function setup(onFinalize: () => Response) {
  const bodies: unknown[] = [];
  const onDone = vi.fn();
  server.use(
    http.post(endpointUrl(endpoints.payrollRuns.finalize), async ({ request }) => {
      bodies.push(await request.json());
      return onFinalize();
    }),
  );
  renderWithProviders(
    <FinalizeDialog
      businessId={businessId}
      storeId={storeId}
      run={run}
      lines={lines}
      onDone={onDone}
    />,
  );
  return { bodies, onDone, user: userEvent.setup() };
}

describe('FinalizeDialog', () => {
  test('shows lines, gross and counts per code; confirm needs the check box; sends the version', async () => {
    const { bodies, onDone, user } = setup(() =>
      HttpResponse.json({ ...run, status: 'finalized', lines: [] }),
    );
    await user.click(screen.getByRole('button', { name: t('payroll:actions.finalize') }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/2 Zeile\(n\)/)).toBeVisible();
    expect(within(dialog).getByText(/339,00\s€/)).toBeVisible();
    expect(within(dialog).getByText(/Ungeplant offen: 2/)).toBeVisible();
    expect(within(dialog).getByText(/Ausstempeln fehlt: 1/)).toBeVisible();
    const confirm = within(dialog).getByRole('button', { name: t('app:payroll.finalize.confirm') });
    expect(confirm).toBeDisabled();
    await user.click(within(dialog).getByLabelText(t('app:payroll.finalize.checked')));
    expect(confirm).toBeEnabled();
    await user.click(confirm);
    await waitFor(() => {
      expect(bodies).toEqual([{ version: 4 }]);
    });
    await waitFor(() => {
      expect(onDone).toHaveBeenCalled();
    });
  });

  test('without warnings there is no check box', async () => {
    server.use(http.post(endpointUrl(endpoints.payrollRuns.finalize), () => HttpResponse.json({})));
    renderWithProviders(
      <FinalizeDialog
        businessId={businessId}
        storeId={storeId}
        run={testRun()}
        lines={[testLine()]}
        onDone={vi.fn()}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: t('payroll:actions.finalize') }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).queryByRole('checkbox')).toBeNull();
    expect(
      within(dialog).getByRole('button', { name: t('app:payroll.finalize.confirm') }),
    ).toBeEnabled();
  });

  test('changed inputs keep the dialog open with the message and a recalculate action', async () => {
    let calculated = 0;
    const { user } = setup(() =>
      HttpResponse.json({ code: 'PAYROLL_INPUTS_CHANGED', message: 'x' }, { status: 409 }),
    );
    server.use(
      http.post(endpointUrl(endpoints.payrollRuns.calculate), () => {
        calculated += 1;
        return HttpResponse.json({ ...run, version: 5, lines: [] }, { status: 201 });
      }),
    );
    await user.click(screen.getByRole('button', { name: t('payroll:actions.finalize') }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByLabelText(t('app:payroll.finalize.checked')));
    await user.click(
      within(dialog).getByRole('button', { name: t('app:payroll.finalize.confirm') }),
    );
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      t('errors:PAYROLL_INPUTS_CHANGED'),
    );
    await user.click(
      within(dialog).getByRole('button', { name: t('payroll:actions.recalculate') }),
    );
    await waitFor(() => {
      expect(calculated).toBe(1);
    });
  });

  test('the check box starts unticked again when the run is recalculated', async () => {
    const user = userEvent.setup();
    const view = renderWithProviders(
      <FinalizeDialog
        businessId={businessId}
        storeId={storeId}
        run={run}
        lines={lines}
        onDone={vi.fn()}
      />,
    );
    await user.click(screen.getByRole('button', { name: t('payroll:actions.finalize') }));
    await user.click(await screen.findByLabelText(t('app:payroll.finalize.checked')));
    expect(screen.getByLabelText(t('app:payroll.finalize.checked'))).toBeChecked();
    view.rerender(
      <AppProviders queryClient={view.queryClient}>
        <FinalizeDialog
          businessId={businessId}
          storeId={storeId}
          run={{ ...run, version: 5 }}
          lines={lines}
          onDone={vi.fn()}
        />
      </AppProviders>,
    );
    await user.click(screen.getByRole('button', { name: t('payroll:actions.finalize') }));
    expect(await screen.findByLabelText(t('app:payroll.finalize.checked'))).not.toBeChecked();
  });

  test('the run warning count gates the check box and unlisted warnings are counted', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <FinalizeDialog
        businessId={businessId}
        storeId={storeId}
        run={testRun({ warningCount: 2 })}
        lines={[testLine()]}
        onDone={vi.fn()}
      />,
    );
    await user.click(screen.getByRole('button', { name: t('payroll:actions.finalize') }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/2 weitere Warnung/)).toBeVisible();
    expect(
      within(dialog).getByRole('button', { name: t('app:payroll.finalize.confirm') }),
    ).toBeDisabled();
  });

  test('legal-risk warnings come first and a store without rules is told', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <FinalizeDialog
        businessId={businessId}
        storeId={storeId}
        run={testRun({ warningCount: 2, surchargeRulesSet: false })}
        lines={[
          testLine({
            warnings: [
              { code: 'UNPLANNED_PENDING', details: { minutes: 30 } },
              { code: 'BELOW_MINIMUM_WAGE', details: { rateCents: 1000, minimumCents: 1282 } },
            ],
          }),
        ]}
        onDone={vi.fn()}
      />,
    );
    await user.click(screen.getByRole('button', { name: t('payroll:actions.finalize') }));
    const dialog = await screen.findByRole('dialog');
    const items = within(dialog).getAllByRole('listitem');
    expect(items[0]).toHaveTextContent(t('app:payroll.warningCodes.BELOW_MINIMUM_WAGE'));
    expect(items[0]).toHaveClass('text-destructive');
    expect(within(dialog).getByRole('note')).toHaveTextContent(t('app:payroll.noRulesNotice'));
  });
});
