import { endpoints, type Invitation } from '@kvnann/gastroflow-contracts';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, test } from 'vitest';
import { AppRouter } from '@/router';
import {
  businessId,
  memberPermissions,
  okMyPermissions,
  ownerPermissions,
  secondStoreId,
  storeId,
  storePath,
  testId,
  testMembership,
  defined,
} from '@/test/fixtures';
import { endpointUrl, failEndpoint, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';
import { t } from '@/test/translate';

const membersHandler = http.get(endpointUrl(endpoints.members.list), () =>
  HttpResponse.json({ items: [], nextCursor: null }),
);

const created: Invitation = {
  id: testId(300),
  email: 'jonas.weber@example.com',
  firstName: 'Jonas',
  lastName: 'Weber',
  stores: [{ storeId, role: 'worker' }],
  status: 'pending',
  expiresAt: '2030-01-01T00:00:00.000Z',
  invitedBy: { memberId: testId(900), name: 'Mia Schneider' },
};

/** A non-owner with `workers: edit` in both stores, as manager in the first and as worker in the second. */
function renderInviter(options: { roles?: [string, string] } = {}) {
  const [first, second] = options.roles ?? ['manager', 'worker'];
  const bodies: unknown[] = [];
  renderWithProviders(<AppRouter />, {
    route: storePath('workers'),
    session: 'authenticated',
    memberships: [
      testMembership({
        businessId,
        name: 'Schneider Gastro',
        stores: [
          { id: storeId, name: 'Stammhaus', role: first === 'manager' ? 'manager' : 'worker' },
          {
            id: secondStoreId,
            name: 'Altstadt',
            role: second === 'manager' ? 'manager' : 'worker',
          },
        ],
      }),
    ],
    permissions: (id) =>
      memberPermissions(id === storeId ? 'manager' : 'worker', { workers: 'edit' }),
  });
  server.use(
    membersHandler,
    http.post(endpointUrl(endpoints.invitations.create), async ({ request }) => {
      bodies.push(await request.json());
      return HttpResponse.json(created, { status: 201 });
    }),
    http.get(endpointUrl(endpoints.invitations.list), () => HttpResponse.json([])),
  );
  return { bodies, user: userEvent.setup() };
}

async function openDialog(user: ReturnType<typeof userEvent.setup>) {
  await user.click(await screen.findByRole('button', { name: t('workers:actions.invite') }));
  return screen.findByRole('dialog');
}

const roleLabel = () => t('app:workers.invite.role');

describe('invite dialog', () => {
  test('offers the manager role only in stores where the user is owner or manager', async () => {
    const { user } = renderInviter();
    const dialog = await openDialog(user);
    const role = within(dialog).getByLabelText(roleLabel());
    expect(within(role).getByRole('option', { name: t('workers:roles.manager') })).toBeVisible();

    await user.selectOptions(
      within(dialog).getByLabelText(t('app:workers.invite.store')),
      'Altstadt',
    );
    const workerOnly = within(dialog).getByLabelText(roleLabel());
    expect(
      within(workerOnly).queryByRole('option', { name: t('workers:roles.manager') }),
    ).toBeNull();
    expect(
      within(workerOnly).getByRole('option', { name: t('workers:roles.worker') }),
    ).toBeVisible();
    expect(dialog).toHaveTextContent(t('app:workers.invite.managerRestricted'));
  });

  test('falls back to worker when the store changes to one that does not allow managers', async () => {
    const { user, bodies } = renderInviter();
    const dialog = await openDialog(user);
    await user.selectOptions(
      within(dialog).getByLabelText(roleLabel()),
      t('workers:roles.manager'),
    );
    await user.selectOptions(
      within(dialog).getByLabelText(t('app:workers.invite.store')),
      'Altstadt',
    );
    await user.type(within(dialog).getByLabelText(t('invitations:fields.email')), created.email);
    await user.type(within(dialog).getByLabelText(t('invitations:fields.firstName')), 'Jonas');
    await user.type(within(dialog).getByLabelText(t('invitations:fields.lastName')), 'Weber');
    await user.click(within(dialog).getByRole('button', { name: t('invitations:actions.create') }));
    await waitFor(() => {
      expect(bodies).toHaveLength(1);
    });
    expect(bodies[0]).toMatchObject({ stores: [{ storeId: secondStoreId, role: 'worker' }] });
  });

  test('never lets the same store be added twice', async () => {
    const { user } = renderInviter();
    const dialog = await openDialog(user);
    const add = within(dialog).getByRole('button', { name: t('invitations:addStore') });
    await user.click(add);
    const [first, second] = within(dialog).getAllByLabelText(t('app:workers.invite.store'));
    expect(
      within(defined(first))
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Stammhaus']);
    expect(
      within(defined(second))
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Altstadt']);
    expect(add).toBeDisabled();
  });

  test('sends the invitation with all stores and closes', async () => {
    const { user, bodies } = renderInviter();
    const dialog = await openDialog(user);
    await user.click(within(dialog).getByRole('button', { name: t('invitations:addStore') }));
    await user.type(within(dialog).getByLabelText(t('invitations:fields.email')), created.email);
    await user.type(within(dialog).getByLabelText(t('invitations:fields.firstName')), 'Jonas');
    await user.type(within(dialog).getByLabelText(t('invitations:fields.lastName')), 'Weber');
    await user.click(within(dialog).getByRole('button', { name: t('invitations:actions.create') }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(bodies).toEqual([
      {
        email: created.email,
        firstName: 'Jonas',
        lastName: 'Weber',
        stores: [
          { storeId, role: 'worker' },
          { storeId: secondStoreId, role: 'worker' },
        ],
      },
    ]);
  });

  test('validates required fields before sending', async () => {
    const { user, bodies } = renderInviter();
    const dialog = await openDialog(user);
    await user.click(within(dialog).getByRole('button', { name: t('invitations:actions.create') }));
    expect(await within(dialog).findAllByText(t('app:validation.required'))).toHaveLength(3);
    expect(bodies).toEqual([]);
  });

  test.each([
    [409, 'ALREADY_MEMBER', 'errors:ALREADY_MEMBER'],
    [409, 'INVITATION_PENDING', 'errors:INVITATION_PENDING'],
    [429, 'RATE_LIMITED', 'app:workers.invite.rateLimited'],
  ])('shows a translated message for %i', async (status, code, key) => {
    const { user } = renderInviter();
    server.use(failEndpoint(endpoints.invitations.create, status, code));
    const dialog = await openDialog(user);
    await user.type(within(dialog).getByLabelText(t('invitations:fields.email')), created.email);
    await user.type(within(dialog).getByLabelText(t('invitations:fields.firstName')), 'Jonas');
    await user.type(within(dialog).getByLabelText(t('invitations:fields.lastName')), 'Weber');
    await user.click(within(dialog).getByRole('button', { name: t('invitations:actions.create') }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(t(key));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  test('owners may invite managers into every store', async () => {
    renderWithProviders(<AppRouter />, { route: storePath('workers'), session: 'authenticated' });
    server.use(membersHandler, okMyPermissions(ownerPermissions));
    const user = userEvent.setup();
    const dialog = await openDialog(user);
    await user.selectOptions(
      within(dialog).getByLabelText(t('app:workers.invite.store')),
      'Altstadt',
    );
    expect(
      within(within(dialog).getByLabelText(roleLabel())).getByRole('option', {
        name: t('workers:roles.manager'),
      }),
    ).toBeVisible();
  });
});
