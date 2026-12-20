import { endpoints, type VacationSettings } from '@kvnann/gastroflow-contracts';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, test } from 'vitest';
import { AppRouter } from '@/router';
import { businessId, memberPermissions, testMembership, storeId } from '@/test/fixtures';
import { endpointUrl, server } from '@/test/msw';
import { location, renderWithProviders } from '@/test/render';
import { t } from '@/test/translate';

function setup(settings: VacationSettings, owner = true) {
  const bodies: unknown[] = [];
  server.use(
    http.get(endpointUrl(endpoints.vacationSettings.get), () => HttpResponse.json(settings)),
    http.put(endpointUrl(endpoints.vacationSettings.put), async ({ request }) => {
      const body = (await request.json()) as VacationSettings;
      bodies.push(body);
      return HttpResponse.json({ ...body, version: body.version + 1 });
    }),
  );
  renderWithProviders(<AppRouter />, {
    route: `/b/${businessId}/vacation-settings`,
    session: 'authenticated',
    ...(owner
      ? {}
      : {
          memberships: [
            testMembership({
              businessId,
              name: 'Schneider Gastro',
              stores: [{ id: storeId, name: 'Stammhaus', role: 'manager' }],
            }),
          ],
          permissions: memberPermissions('manager', {}),
        }),
  });
  return { bodies, user: userEvent.setup() };
}

describe('vacation settings', () => {
  test('"never expires" sends a null deadline with the version', async () => {
    const { user, bodies } = setup({ carryOverUntil: '03-31', version: 4 });
    await user.click(await screen.findByLabelText(t('absences:settings.neverExpires')));
    await user.click(screen.getByRole('button', { name: t('common:save') }));
    await waitFor(() => {
      expect(bodies).toEqual([{ carryOverUntil: null, version: 4 }]);
    });
  });

  test('sends the chosen month and day', async () => {
    const { user, bodies } = setup({ carryOverUntil: null, version: 0 });
    await user.click(await screen.findByLabelText(t('absences:settings.neverExpires')));
    await user.selectOptions(screen.getByLabelText(t('app:vacation.settings.month')), '04');
    await user.clear(screen.getByLabelText(t('app:vacation.settings.day')));
    await user.type(screen.getByLabelText(t('app:vacation.settings.day')), '30');
    await user.click(screen.getByRole('button', { name: t('common:save') }));
    await waitFor(() => {
      expect(bodies).toEqual([{ carryOverUntil: '04-30', version: 0 }]);
    });
  });

  test('is closed to members who are not owners', async () => {
    setup({ carryOverUntil: null, version: 0 }, false);
    await waitFor(() => {
      expect(location()).not.toContain('vacation-settings');
    });
  });
});
