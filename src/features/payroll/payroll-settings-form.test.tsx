import { defaultWageTypeMappings, endpoints } from '@kvnann/gastroflow-contracts';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, test } from 'vitest';
import { businessId } from '@/test/fixtures';
import { endpointUrl } from '@/test/msw';
import { testPayrollSettings } from '@/test/payroll';
import { renderPayroll } from '@/test/payroll-page';
import { t } from '@/test/translate';

const route = `/b/${businessId}/payroll-settings`;

function setup(
  initial = testPayrollSettings({ wageTypes: [...defaultWageTypeMappings], version: 2 }),
) {
  let settings = initial;
  const bodies: unknown[] = [];
  const view = renderPayroll({
    route,
    handlers: [
      http.get(endpointUrl(endpoints.payrollSettings.get), () => HttpResponse.json(settings)),
      http.get(endpointUrl(endpoints.payrollPersonnelNumbers.list), () =>
        HttpResponse.json({ members: [] }),
      ),
      http.put(endpointUrl(endpoints.payrollSettings.put), async ({ request }) => {
        const body = (await request.json()) as { version: number };
        bodies.push(body);
        if (body.version !== settings.version) {
          return HttpResponse.json({ code: 'VERSION_CONFLICT', message: 'x' }, { status: 409 });
        }
        return HttpResponse.json({ ...settings, version: settings.version + 1 });
      }),
    ],
  });
  return {
    bodies,
    user: userEvent.setup(),
    queryClient: view.queryClient,
    change: (next: typeof initial) => {
      settings = next;
    },
  };
}

describe('payroll settings form', () => {
  test('shows the saved numbers and the confirmation date; saving sends the version', async () => {
    const { bodies, user } = setup();
    expect(await screen.findByLabelText(t('app:payroll.settingsPage.consultant'))).toHaveValue(
      '1234567',
    );
    expect(screen.getByText(/bestätigt am 01\.12\.2026/)).toBeVisible();
    await user.click(
      screen.getByRole('button', { name: t('app:payroll.settingsPage.saveConfirm') }),
    );
    await waitFor(() => {
      expect(bodies).toHaveLength(1);
    });
    expect(bodies[0]).toMatchObject({
      datevConsultantNumber: 1234567,
      datevClientNumber: 12345,
      version: 2,
    });
    expect((bodies[0] as { wageTypes: unknown[] }).wageTypes).toHaveLength(
      defaultWageTypeMappings.length,
    );
  });

  test('a client number of 100000 is refused and nothing is sent', async () => {
    const { bodies, user } = setup();
    const client = await screen.findByLabelText(t('app:payroll.settingsPage.client'));
    await user.clear(client);
    await user.type(client, '100000');
    await user.click(
      screen.getByRole('button', { name: t('app:payroll.settingsPage.saveConfirm') }),
    );
    expect(await screen.findByRole('alert')).toBeVisible();
    expect(bodies).toHaveLength(0);
  });

  test('the salary wage type can only be transferred as an amount', async () => {
    setup();
    const row = (await screen.findByText(t('payroll:components.salary'))).closest(
      'tr',
    ) as HTMLElement;
    const select = within(row).getByRole('combobox');
    expect(select).toBeDisabled();
    expect(select).toHaveValue('amount');
  });

  test('a custom surcharge wage type is added by kind and percentage', async () => {
    const { bodies, user } = setup();
    await user.selectOptions(
      await screen.findByLabelText(t('app:payroll.settingsPage.customKind')),
      'night',
    );
    await user.type(screen.getByLabelText(t('app:payroll.settingsPage.customPercent')), '30');
    await user.click(screen.getByRole('button', { name: t('app:payroll.settingsPage.customAdd') }));
    const row = (await screen.findByText(/Nachtzuschlag 30 %/)).closest('tr') as HTMLElement;
    await user.type(within(row).getByRole('spinbutton'), '1700');
    await user.click(
      screen.getByRole('button', { name: t('app:payroll.settingsPage.saveConfirm') }),
    );
    await waitFor(() => {
      expect(bodies).toHaveLength(1);
    });
    expect(
      (bodies[0] as { wageTypes: { componentKey: string; wageType: number }[] }).wageTypes,
    ).toContainEqual({
      componentKey: 'surcharge:night:3000',
      wageType: 1700,
      transfer: 'amount',
    });
  });

  test('a refetched version replaces the form; saving sends the version that is shown', async () => {
    const { bodies, user, queryClient, change } = setup();
    expect(await screen.findByLabelText(t('app:payroll.settingsPage.client'))).toHaveValue('12345');
    change(
      testPayrollSettings({
        datevClientNumber: 777,
        wageTypes: [...defaultWageTypeMappings],
        version: 3,
      }),
    );
    await queryClient.invalidateQueries({ queryKey: [businessId, 'payroll-settings'] });
    await waitFor(() => {
      expect(screen.getByLabelText(t('app:payroll.settingsPage.client'))).toHaveValue('777');
    });
    await user.click(
      screen.getByRole('button', { name: t('app:payroll.settingsPage.saveConfirm') }),
    );
    await waitFor(() => {
      expect(bodies).toHaveLength(1);
    });
    expect(bodies[0]).toMatchObject({ datevClientNumber: 777, version: 3 });
  });

  test("a conflict shows the message and the other person's values, without a retry", async () => {
    const { bodies, user, change } = setup();
    await screen.findByLabelText(t('app:payroll.settingsPage.client'));
    change(
      testPayrollSettings({
        datevClientNumber: 888,
        wageTypes: [...defaultWageTypeMappings],
        version: 3,
      }),
    );
    await user.click(
      screen.getByRole('button', { name: t('app:payroll.settingsPage.saveConfirm') }),
    );
    expect(await screen.findByText(t('app:payroll.settingsPage.conflict'))).toBeVisible();
    await waitFor(() => {
      expect(screen.getByLabelText(t('app:payroll.settingsPage.client'))).toHaveValue('888');
    });
    expect(bodies).toHaveLength(1);
  });
});
