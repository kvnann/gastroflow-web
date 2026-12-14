import { endpoints } from '@kvnann/gastroflow-contracts';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, test } from 'vitest';
import { AppRouter } from '@/router';
import {
  businessId,
  secondStoreId,
  storeId,
  storePath,
  testId,
  testMember,
  testMembership,
} from '@/test/fixtures';
import { endpointUrl, failEndpoint, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';
import { t } from '@/test/translate';

function renderDetail(
  member = testMember(),
  options: { owner?: boolean; payrollIn?: string[] } = {},
) {
  const calls: { method: string; url: string; body: unknown }[] = [];
  const record = async (request: Request) => {
    const text = await request.clone().text();
    calls.push({
      method: request.method,
      url: new URL(request.url).pathname,
      body: text ? JSON.parse(text) : null,
    });
  };
  server.use(
    http.get(endpointUrl(endpoints.members.get), () => HttpResponse.json(member)),
    http.get(endpointUrl(endpoints.permissions.getForMember), () =>
      HttpResponse.json({ memberId: member.id, storeId, role: 'worker', grants: [] }),
    ),
    http.put(endpointUrl(endpoints.members.assignStore), async ({ request, params }) => {
      await record(request);
      const body = (await request.clone().json()) as { role: 'manager' | 'worker' };
      return HttpResponse.json({
        ...member,
        stores: [
          ...member.stores,
          { storeId: String(params.storeId), role: body.role, active: true },
        ],
      });
    }),
    http.post(endpointUrl(endpoints.owners.add), async ({ request }) => {
      await record(request);
      return HttpResponse.json({ ...member, isOwner: true, stores: [] });
    }),
  );
  renderWithProviders(<AppRouter />, {
    route: storePath(`workers/${member.id}`),
    session: 'authenticated',
    ...(options.owner === false
      ? {
          memberships: [
            testMembership({
              businessId,
              name: 'Schneider Gastro',
              stores: [
                { id: storeId, name: 'Stammhaus', role: 'manager' },
                { id: secondStoreId, name: 'Altstadt', role: 'worker' },
              ],
            }),
          ],
          permissions: (id: string) => ({
            isOwner: false,
            role: id === storeId ? ('manager' as const) : ('worker' as const),
            grants: [
              { section: 'workers' as const, level: 'edit' as const, canGrant: false },
              ...(options.payrollIn?.includes(id)
                ? [{ section: 'payroll' as const, level: 'edit' as const, canGrant: false }]
                : []),
            ],
          }),
        }
      : {}),
  });
  return { calls, user: userEvent.setup() };
}

describe('member detail', () => {
  test('a member that is not visible shows not found', async () => {
    server.use(failEndpoint(endpoints.members.get, 404, 'NOT_FOUND'));
    renderWithProviders(<AppRouter />, {
      route: storePath(`workers/${testId(404)}`),
      session: 'authenticated',
    });
    expect(
      await screen.findByRole('heading', { name: t('app:workers.detail.notFoundTitle') }),
    ).toBeVisible();
  });

  test('promoting to owner says that store assignments and grants are cleared', async () => {
    const { user, calls } = renderDetail();
    await user.click(await screen.findByRole('button', { name: t('workers:owners.make') }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent(
      t('app:workers.detail.owners.makeClears', { name: 'Jonas Weber' }),
    );
    await user.click(within(dialog).getByRole('button', { name: t('common:confirm') }));
    await waitFor(() => {
      expect(calls).toEqual([
        {
          method: 'POST',
          url: `/v1/businesses/${businessId}/owners`,
          body: { memberId: testId(500) },
        },
      ]);
    });
    expect(await screen.findByRole('button', { name: t('workers:owners.remove') })).toBeVisible();
  });

  test('removing the last owner shows LAST_OWNER translated and says the person stays a member', async () => {
    server.use(failEndpoint(endpoints.owners.remove, 409, 'LAST_OWNER'));
    const { user } = renderDetail(testMember({ isOwner: true, stores: [] }));
    await user.click(await screen.findByRole('button', { name: t('workers:owners.remove') }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent(
      t('app:workers.detail.owners.removeKeeps', { name: 'Jonas Weber' }),
    );
    await user.click(within(dialog).getByRole('button', { name: t('common:confirm') }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(t('errors:LAST_OWNER'));
  });

  test('owner actions are hidden from non-owners', async () => {
    renderDetail(testMember(), { owner: false });
    await screen.findByRole('heading', { name: 'Jonas Weber' });
    expect(screen.queryByRole('button', { name: t('workers:owners.make') })).toBeNull();
  });

  test('a pay override card needs payroll rights in its own store, not the open one', async () => {
    server.use(
      http.get(endpointUrl(endpoints.payOverrides.get), () =>
        HttpResponse.json({ payOverride: null }),
      ),
      http.get(endpointUrl(endpoints.contracts.list), () => HttpResponse.json([])),
    );
    const { calls } = renderDetail(
      testMember({
        stores: [
          { storeId, role: 'manager', active: true },
          { storeId: secondStoreId, role: 'worker', active: true },
        ],
      }),
      { owner: false, payrollIn: [storeId] },
    );
    expect(
      await screen.findByText(t('app:contracts.payOverride.title', { store: 'Stammhaus' })),
    ).toBeVisible();
    expect(
      screen.queryByText(t('app:contracts.payOverride.title', { store: 'Altstadt' })),
    ).toBeNull();
    expect(calls).toEqual([]);
  });

  test('promoting an owner reloads the memberships', async () => {
    let loads = 0;
    server.events.on('request:start', ({ request }) => {
      if (new URL(request.url).pathname === '/v1/me/memberships') loads += 1;
    });
    const { user } = renderDetail();
    await user.click(await screen.findByRole('button', { name: t('workers:owners.make') }));
    const dialog = await screen.findByRole('alertdialog');
    const before = loads;
    await user.click(within(dialog).getByRole('button', { name: t('common:confirm') }));
    await waitFor(() => {
      expect(loads).toBeGreaterThan(before);
    });
  });

  test('assigns a store; managers cannot be assigned where the user is only a worker', async () => {
    const { user, calls } = renderDetail(testMember(), { owner: false });
    const store = await screen.findByLabelText(t('app:workers.detail.stores.store'));
    expect(within(store).getByRole('option', { name: 'Altstadt' })).toBeVisible();
    const role = screen.getByLabelText(t('app:workers.detail.stores.role'));
    expect(within(role).queryByRole('option', { name: t('workers:roles.manager') })).toBeNull();
    await user.click(screen.getByRole('button', { name: t('workers:storeAssignments.add') }));
    await waitFor(() => {
      expect(calls).toEqual([
        {
          method: 'PUT',
          url: `/v1/businesses/${businessId}/members/${testId(500)}/stores/${secondStoreId}`,
          body: { role: 'worker' },
        },
      ]);
    });
  });
});
