import { endpoints, type SchedulingSettings } from '@kvnann/gastroflow-contracts';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, test } from 'vitest';
import { AppRouter } from '@/router';
import {
  businessId,
  defined,
  memberPermissions,
  okBusiness,
  okStoreGet,
  ownerPermissions,
  storeId,
  storePath,
  testMembership,
  testStore,
} from '@/test/fixtures';
import { endpointUrl, failEndpoint, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';
import { t } from '@/test/translate';

const settings: SchedulingSettings = {
  storeId,
  openingHours: [{ weekday: 1, opens: '09:00', closes: '22:00' }],
  minShiftMinutes: 240,
  maxShiftMinutes: 645,
  restMinutes: 660,
  claimMode: 'approval',
  version: 3,
};

function renderSettings(options: { manager?: 'view' | 'edit' } = {}) {
  const puts: unknown[] = [];
  let current = settings;
  server.use(
    okBusiness(),
    okStoreGet([testStore({ id: storeId, timezone: 'Europe/Berlin' })]),
    http.get(endpointUrl(endpoints.schedulingSettings.get), () => HttpResponse.json(current)),
    http.put(endpointUrl(endpoints.schedulingSettings.put), async ({ request }) => {
      const body = (await request.json()) as Omit<SchedulingSettings, 'storeId'>;
      puts.push(body);
      current = { ...body, storeId, version: body.version + 1 };
      return HttpResponse.json(current);
    }),
  );
  renderWithProviders(<AppRouter />, {
    route: storePath('store-settings/scheduling'),
    session: 'authenticated',
    ...(options.manager
      ? {
          memberships: [
            testMembership({
              businessId,
              name: 'Schneider Gastro',
              stores: [{ id: storeId, name: 'Stammhaus', role: 'manager' }],
            }),
          ],
          permissions: memberPermissions('manager', { store_settings: options.manager }),
        }
      : { permissions: ownerPermissions }),
  });
  return {
    puts,
    user: userEvent.setup(),
    setCurrent: (next: SchedulingSettings) => {
      current = next;
    },
  };
}

const options = (select: HTMLElement) =>
  within(select)
    .getAllByRole('option')
    .map((option) => option.textContent);

describe('scheduling settings', () => {
  test('rest offers only the legal range', async () => {
    renderSettings();
    const rest = await screen.findByLabelText(t('app:scheduling.rest'));
    expect(options(rest)).toEqual(['10 h', '10,5 h', '11 h']);
    expect(rest).toHaveValue('660');
    expect(screen.getByText(t('scheduling:settings.restHint'))).toBeInTheDocument();
  });

  test('shows the saved values as hours and sends the version with the changes', async () => {
    const { user, puts } = renderSettings();
    const shortest = await screen.findByLabelText(t('app:scheduling.minShift'));
    expect(shortest).toHaveValue('4');
    expect(screen.getByLabelText(t('app:scheduling.maxShift'))).toHaveValue('10,75');
    await user.clear(shortest);
    await user.type(shortest, '5,5');
    await user.selectOptions(screen.getByLabelText(t('app:scheduling.rest')), '10,5 h');
    await user.click(
      screen.getByRole('radio', { name: t('scheduling:settings.claimModeInstant') }),
    );
    await user.click(screen.getByRole('button', { name: t('common:save') }));
    await waitFor(() => {
      expect(puts).toEqual([
        {
          openingHours: [{ weekday: 1, opens: '09:00', closes: '22:00' }],
          minShiftMinutes: 330,
          maxShiftMinutes: 645,
          restMinutes: 630,
          claimMode: 'instant',
          version: 3,
        },
      ]);
    });
  });

  test('opening hours allow two ranges per day and are saved flat', async () => {
    const { user, puts } = renderSettings();
    const monday = await screen.findByRole('group', { name: t('scheduling:weekdays.1') });
    await user.click(
      within(monday).getByRole('button', { name: new RegExp(t('scheduling:settings.addHours')) }),
    );
    expect(
      within(monday).queryByRole('button', { name: new RegExp(t('scheduling:settings.addHours')) }),
    ).toBeNull();
    const [opens, closes] = within(monday).getAllByLabelText(
      new RegExp(`${t('scheduling:settings.opens')} 2|${t('scheduling:settings.closes')} 2`),
    );
    await user.type(defined(opens), '1700');
    await user.type(defined(closes), '2300');
    await user.click(screen.getByRole('button', { name: t('common:save') }));
    await waitFor(() => {
      expect(puts).toHaveLength(1);
    });
    expect((puts[0] as SchedulingSettings).openingHours).toEqual([
      { weekday: 1, opens: '09:00', closes: '22:00' },
      { weekday: 1, opens: '17:00', closes: '23:00' },
    ]);
  });

  test('a shortest shift outside the allowed range is refused before any request', async () => {
    const { user, puts } = renderSettings();
    const shortest = await screen.findByLabelText(t('app:scheduling.minShift'));
    await user.clear(shortest);
    await user.type(shortest, '12');
    await user.click(screen.getByRole('button', { name: t('common:save') }));
    expect(await screen.findByText(/^Gib Stunden zwischen/)).toBeInTheDocument();
    expect(puts).toEqual([]);
  });

  test('view-only user sees no save button', async () => {
    renderSettings({ manager: 'view' });
    expect(await screen.findByLabelText(t('app:scheduling.minShift'))).toBeDisabled();
    expect(screen.queryByRole('button', { name: t('common:save') })).toBeNull();
  });

  test('a stale settings version shows the conflict message and reloads', async () => {
    const { user, setCurrent } = renderSettings();
    const shortest = await screen.findByLabelText(t('app:scheduling.minShift'));
    server.use(failEndpoint(endpoints.schedulingSettings.put, 409, 'VERSION_CONFLICT'));
    setCurrent({ ...settings, minShiftMinutes: 360, version: 4 });
    await user.clear(shortest);
    await user.type(shortest, '5');
    await user.click(screen.getByRole('button', { name: t('common:save') }));
    expect(await screen.findByRole('alert')).toHaveTextContent(t('errors:VERSION_CONFLICT'));
    await waitFor(() => {
      expect(screen.getByLabelText(t('app:scheduling.minShift'))).toHaveValue('6');
    });
  });
});
