import { endpoints } from '@kvnann/gastroflow-contracts';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, test } from 'vitest';
import { businessId } from '@/test/fixtures';
import { endpointUrl } from '@/test/msw';
import { lena, paul, testPayrollSettings } from '@/test/payroll';
import { renderPayroll } from '@/test/payroll-page';
import { t } from '@/test/translate';

const members = {
  members: [
    {
      memberId: lena,
      firstName: 'Lena',
      lastName: 'Hoffmann',
      status: 'active',
      personnelNumber: 101,
    },
    {
      memberId: paul,
      firstName: 'Paul',
      lastName: 'Becker',
      status: 'active',
      personnelNumber: null,
    },
  ],
};

function setup(onPut: () => Response = () => HttpResponse.json(members)) {
  let current = members;
  const bodies: unknown[] = [];
  const view = renderPayroll({
    route: `/b/${businessId}/payroll-settings`,
    handlers: [
      http.get(endpointUrl(endpoints.payrollSettings.get), () =>
        HttpResponse.json(testPayrollSettings()),
      ),
      http.get(endpointUrl(endpoints.payrollPersonnelNumbers.list), () =>
        HttpResponse.json(current),
      ),
      http.put(endpointUrl(endpoints.payrollPersonnelNumbers.put), async ({ request }) => {
        bodies.push(await request.json());
        return onPut();
      }),
    ],
  });
  return {
    bodies,
    user: userEvent.setup(),
    queryClient: view.queryClient,
    change: (next: typeof members) => {
      current = next;
    },
  };
}

describe('personnel numbers form', () => {
  test('two equal numbers are flagged before anything is sent', async () => {
    const { bodies, user } = setup();
    const paulInput = await screen.findByLabelText(/Paul Becker/);
    await user.type(paulInput, '101');
    await user.click(
      screen.getByRole('button', { name: t('app:payroll.settingsPage.savePersonnel') }),
    );
    expect(await screen.findAllByText(t('app:payroll.settingsPage.duplicate'))).toHaveLength(2);
    expect(bodies).toHaveLength(0);
  });

  test('only changed numbers are sent; a taken number is shown on the row', async () => {
    const { bodies, user } = setup(() =>
      HttpResponse.json({ code: 'PERSONNEL_NUMBER_TAKEN', message: 'x' }, { status: 422 }),
    );
    await user.type(await screen.findByLabelText(/Paul Becker/), '102');
    await user.click(
      screen.getByRole('button', { name: t('app:payroll.settingsPage.savePersonnel') }),
    );
    await waitFor(() => {
      expect(bodies).toEqual([{ numbers: [{ memberId: paul, personnelNumber: 102 }] }]);
    });
    expect(await screen.findByText(t('errors:PERSONNEL_NUMBER_TAKEN'))).toBeVisible();
  });

  test('a background refetch does not make untouched rows count as changed', async () => {
    const { bodies, user, queryClient, change } = setup();
    await user.type(await screen.findByLabelText(/Paul Becker/), '102');
    // Somebody else gives Lena another number while this form is open.
    change({
      members: [{ ...members.members[0], personnelNumber: 105 }, members.members[1]],
    } as typeof members);
    await queryClient.invalidateQueries({ queryKey: [businessId, 'payroll-personnel-numbers'] });
    await waitFor(() => {
      expect(queryClient.getQueryData([businessId, 'payroll-personnel-numbers'])).toMatchObject({
        members: [{ personnelNumber: 105 }, expect.anything()],
      });
    });
    // The typed value survives and Lena's row is neither reset nor sent.
    expect(screen.getByLabelText(/Paul Becker/)).toHaveValue('102');
    await user.click(
      screen.getByRole('button', { name: t('app:payroll.settingsPage.savePersonnel') }),
    );
    await waitFor(() => {
      expect(bodies).toEqual([{ numbers: [{ memberId: paul, personnelNumber: 102 }] }]);
    });
  });
});
