import { endpoints, regions } from '@kvnann/gastroflow-contracts';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, test } from 'vitest';
import { AppRouter } from '@/router';
import {
  memberPermissions,
  okStoreGet,
  ownerPermissions,
  storeId,
  storePath,
  testMembership,
  testStore,
  businessId,
} from '@/test/fixtures';
import { endpointUrl, failEndpoint, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';
import { t } from '@/test/translate';

const store = testStore({ id: storeId, phone: '030 1234567' });

function renderSettings(
  options: { status?: 'active' | 'archived'; manager?: 'view' | 'edit' } = {},
) {
  const bodies: unknown[] = [];
  const current = testStore({ ...store, status: options.status ?? 'active' });
  const manager = options.manager;
  renderWithProviders(<AppRouter />, {
    route: storePath('store-settings'),
    session: 'authenticated',
    ...(manager
      ? {
          memberships: [
            testMembership({
              businessId,
              name: 'Schneider Gastro',
              stores: [{ id: storeId, name: 'Stammhaus', role: 'manager' }],
            }),
          ],
          permissions: memberPermissions('manager', { store_settings: manager }),
        }
      : { permissions: ownerPermissions }),
  });
  server.use(
    okStoreGet([current]),
    http.patch(endpointUrl(endpoints.stores.update), async ({ request }) => {
      bodies.push(await request.json());
      return HttpResponse.json(current);
    }),
  );
  return { bodies, user: userEvent.setup() };
}

describe('store settings form', () => {
  test('a member with view only sees disabled fields and no save button', async () => {
    renderSettings({ manager: 'view' });
    const name = await screen.findByLabelText(t('stores:fields.name'));
    expect(name).toBeDisabled();
    expect(name).toHaveValue('Stammhaus');
    expect(screen.getByLabelText(t('stores:fields.region'))).toBeDisabled();
    expect(screen.getByLabelText(t('stores:fields.timezone'))).toBeDisabled();
    expect(screen.getByText(t('stores:edit.viewOnly'))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t('common:save') })).not.toBeInTheDocument();
  });

  test('the region select lists the 16 translated states', async () => {
    renderSettings({ manager: 'edit' });
    const select = await screen.findByLabelText(t('stores:fields.region'));
    const labels = within(select)
      .getAllByRole('option')
      .map((option) => option.textContent);
    expect(labels).toHaveLength(16);
    expect(labels).toEqual(expect.arrayContaining(regions.map((r) => t(`stores:regions.${r}`))));
  });

  test('an editor saves the changed fields', async () => {
    const { user, bodies } = renderSettings({ manager: 'edit' });
    const name = await screen.findByLabelText(t('stores:fields.name'));
    await user.clear(name);
    await user.type(name, 'Altstadt');
    await user.click(screen.getByRole('button', { name: t('common:save') }));
    expect(await screen.findByText(t('stores:edit.saved'))).toBeInTheDocument();
    expect(bodies).toEqual([
      {
        name: 'Altstadt',
        address: store.address,
        region: 'DE-BE',
        timezone: 'Europe/Berlin',
        phone: '030 1234567',
      },
    ]);
  });

  test('clearing the phone sends null', async () => {
    const { user, bodies } = renderSettings({ manager: 'edit' });
    await user.clear(await screen.findByLabelText(t('stores:fields.phone')));
    await user.click(screen.getByRole('button', { name: t('common:save') }));
    await screen.findByText(t('stores:edit.saved'));
    expect(bodies[0]).toMatchObject({ phone: null });
  });

  test('an archived store is read-only for everyone, even owners', async () => {
    renderSettings({ status: 'archived' });
    expect(await screen.findByText(t('stores:archivedNotice'))).toBeInTheDocument();
    expect(screen.getByLabelText(t('stores:fields.name'))).toBeDisabled();
    expect(screen.queryByRole('button', { name: t('common:save') })).not.toBeInTheDocument();
  });

  test('a conflict from the API is shown translated', async () => {
    const { user } = renderSettings({ manager: 'edit' });
    await screen.findByLabelText(t('stores:fields.name'));
    server.use(failEndpoint(endpoints.stores.update, 409, 'CONFLICT'));
    await user.type(screen.getByLabelText(t('stores:fields.name')), 'x');
    await user.click(screen.getByRole('button', { name: t('common:save') }));
    expect(await screen.findByRole('alert')).toHaveTextContent(t('errors:CONFLICT'));
  });
});
