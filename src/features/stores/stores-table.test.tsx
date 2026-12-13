import { endpoints, type Store } from '@kvnann/gastroflow-contracts';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, test } from 'vitest';
import { AppRouter } from '@/router';
import { businessId, okStoreGet, secondStoreId, storeId, testStore } from '@/test/fixtures';
import { endpointUrl, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';
import { t } from '@/test/translate';

function renderStores() {
  let stores: Store[] = [
    testStore({ id: storeId, name: 'Stammhaus' }),
    testStore({ id: secondStoreId, name: 'Altstadt', status: 'archived' }),
  ];
  const archived: string[] = [];
  const created: unknown[] = [];
  renderWithProviders(<AppRouter />, {
    route: `/b/${businessId}/stores`,
    session: 'authenticated',
  });
  server.use(
    okStoreGet(stores),
    http.get(endpointUrl(endpoints.stores.list), () => HttpResponse.json(stores)),
    http.post(endpointUrl(endpoints.stores.archive), ({ params }) => {
      archived.push(String(params.storeId));
      stores = stores.map((s) => (s.id === params.storeId ? { ...s, status: 'archived' } : s));
      return HttpResponse.json(stores.find((s) => s.id === params.storeId));
    }),
    http.post(endpointUrl(endpoints.stores.create), async ({ request }) => {
      const body = (await request.json()) as Partial<Store>;
      created.push(body);
      const store = testStore({ id: '0195f3a0-7b1c-7d2e-8f3a-000000000099', ...body });
      stores = [...stores, store];
      return HttpResponse.json(store, { status: 201 });
    }),
  );
  return { archived, created, user: userEvent.setup() };
}

describe('stores list', () => {
  test('lists the stores with their status', async () => {
    renderStores();
    expect(await screen.findByRole('link', { name: 'Stammhaus' })).toBeInTheDocument();
    const [, active, archived] = screen.getAllByRole('row');
    expect(active).toHaveTextContent(t('stores:status.active'));
    expect(archived).toHaveTextContent(t('stores:status.archived'));
  });

  test('archiving asks for confirmation naming the store, and cancelling sends nothing', async () => {
    const { user, archived } = renderStores();
    await screen.findByRole('table');
    await user.click(screen.getByRole('button', { name: t('stores:archive.action') }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent(t('stores:archive.confirm', { name: 'Stammhaus' }));
    await user.click(within(dialog).getByRole('button', { name: t('common:cancel') }));
    expect(archived).toEqual([]);
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });

  test('confirming archives the store; archived stores offer no archive action', async () => {
    const { user, archived } = renderStores();
    await screen.findByRole('table');
    expect(screen.getAllByRole('button', { name: t('stores:archive.action') })).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: t('stores:archive.action') }));
    const dialog = await screen.findByRole('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: t('stores:archive.action') }));
    await waitFor(() => {
      expect(archived).toEqual([storeId]);
    });
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: t('stores:archive.action') })).toBeNull();
    });
  });

  test('the create dialog adds a store with a contract-valid body', async () => {
    const { user, created } = renderStores();
    await user.click(await screen.findByRole('button', { name: t('stores:create.title') }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByLabelText(t('stores:fields.name')), 'Neustadt');
    await user.type(within(dialog).getByLabelText(t('stores:fields.street')), 'Markt 2');
    await user.type(within(dialog).getByLabelText(t('stores:fields.postalCode')), '80331');
    await user.type(within(dialog).getByLabelText(t('stores:fields.city')), 'München');
    await user.selectOptions(
      within(dialog).getByLabelText(t('stores:fields.region')),
      t('stores:regions.DE-BY'),
    );
    await user.click(within(dialog).getByRole('button', { name: t('stores:create.submit') }));
    expect(await screen.findByText('Neustadt')).toBeInTheDocument();
    expect(created).toEqual([
      {
        name: 'Neustadt',
        address: { street: 'Markt 2', postalCode: '80331', city: 'München' },
        region: 'DE-BY',
        timezone: 'Europe/Berlin',
      },
    ]);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
