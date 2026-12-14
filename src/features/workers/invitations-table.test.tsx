import { endpoints, type Invitation } from '@kvnann/gastroflow-contracts';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, test } from 'vitest';
import { AppRouter } from '@/router';
import {
  businessId,
  memberPermissions,
  storeId,
  storePath,
  testId,
  testMembership,
  defined,
} from '@/test/fixtures';
import { endpointUrl, failEndpoint, server } from '@/test/msw';
import { renderWithProviders } from '@/test/render';
import { t } from '@/test/translate';

function invitation(n: number, overrides: Partial<Invitation> = {}): Invitation {
  return {
    id: testId(400 + n),
    email: `gast${String(n)}@example.com`,
    firstName: `Gast${String(n)}`,
    lastName: 'Becker',
    stores: [{ storeId, role: 'worker' }],
    status: 'pending',
    expiresAt: '2030-01-15T00:00:00.000Z',
    invitedBy: { memberId: testId(900), name: 'Mia Schneider' },
    ...overrides,
  };
}

async function renderInvitations(invitations: Invitation[], canEdit = true) {
  const calls: string[] = [];
  renderWithProviders(<AppRouter />, {
    route: storePath('workers'),
    session: 'authenticated',
    ...(canEdit
      ? {}
      : {
          memberships: [
            testMembership({
              businessId,
              name: 'Schneider Gastro',
              stores: [{ id: storeId, name: 'Stammhaus', role: 'manager' }],
            }),
          ],
          permissions: memberPermissions('manager', { workers: 'view' }),
        }),
  });
  server.use(
    http.get(endpointUrl(endpoints.members.list), () =>
      HttpResponse.json({ items: [], nextCursor: null }),
    ),
    http.get(endpointUrl(endpoints.invitations.list), () => HttpResponse.json(invitations)),
    http.post(endpointUrl(endpoints.invitations.resend), ({ params }) => {
      calls.push(`resend:${String(params.invitationId)}`);
      return HttpResponse.json(invitations[0]);
    }),
    http.post(endpointUrl(endpoints.invitations.revoke), ({ params }) => {
      calls.push(`revoke:${String(params.invitationId)}`);
      return HttpResponse.json({ ...invitations[0], status: 'revoked' });
    }),
  );
  const user = userEvent.setup();
  await user.click(await screen.findByRole('tab', { name: t('workers:tabs.invitations') }));
  return { calls, user };
}

describe('invitations', () => {
  test('lists status, expiry and who invited; pending ones can be resent or revoked, expired ones resent', async () => {
    await renderInvitations([
      invitation(1),
      invitation(2, { status: 'expired' }),
      invitation(3, { status: 'revoked' }),
      invitation(4, { status: 'accepted' }),
    ]);
    const rows = (await screen.findAllByRole('row')).slice(1);
    expect(rows).toHaveLength(4);
    expect(rows[0]).toHaveTextContent('gast1@example.com');
    expect(rows[0]).toHaveTextContent('Stammhaus');
    expect(rows[0]).toHaveTextContent(t('invitations:status.pending'));
    expect(rows[0]).toHaveTextContent('Mia Schneider');
    expect(rows[0]).toHaveTextContent(
      new Intl.DateTimeFormat('de', { dateStyle: 'medium' }).format(new Date('2030-01-15')),
    );
    expect(within(defined(rows[0])).getAllByRole('button')).toHaveLength(2);
    const expired = within(defined(rows[1])).getAllByRole('button');
    expect(expired.map((b) => b.textContent)).toEqual([t('invitations:actions.resend')]);
    for (const row of rows.slice(2)) expect(within(row).queryAllByRole('button')).toHaveLength(0);
  });

  test('resends a pending invitation', async () => {
    const { calls, user } = await renderInvitations([invitation(1)]);
    await user.click(await screen.findByRole('button', { name: t('invitations:actions.resend') }));
    await waitFor(() => {
      expect(calls).toEqual([`resend:${testId(401)}`]);
    });
  });

  test('shows a translated message when resending is rate limited', async () => {
    const { user } = await renderInvitations([invitation(1)]);
    server.use(failEndpoint(endpoints.invitations.resend, 429, 'RATE_LIMITED'));
    await user.click(await screen.findByRole('button', { name: t('invitations:actions.resend') }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      t('app:workers.invitations.resendRateLimited'),
    );
  });

  test('revoking asks for confirmation naming the email; cancelling sends nothing', async () => {
    const { calls, user } = await renderInvitations([invitation(1)]);
    await user.click(await screen.findByRole('button', { name: t('invitations:actions.revoke') }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent('gast1@example.com');
    await user.click(within(dialog).getByRole('button', { name: t('common:cancel') }));
    expect(calls).toEqual([]);

    await user.click(screen.getByRole('button', { name: t('invitations:actions.revoke') }));
    const again = await screen.findByRole('alertdialog');
    await user.click(within(again).getByRole('button', { name: t('invitations:actions.revoke') }));
    await waitFor(() => {
      expect(calls).toEqual([`revoke:${testId(401)}`]);
    });
    await waitFor(() => {
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    });
  });

  test('users who may only view workers see invitations without actions', async () => {
    await renderInvitations([invitation(1)], false);
    expect(await screen.findByText('gast1@example.com')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t('invitations:actions.resend') })).toBeNull();
  });

  test('says so when there are no invitations', async () => {
    await renderInvitations([]);
    expect(await screen.findByText(t('invitations:empty'))).toBeInTheDocument();
  });
});
