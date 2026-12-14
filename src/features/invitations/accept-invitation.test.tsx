import { endpoints } from '@kvnann/gastroflow-contracts';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, test } from 'vitest';
import { AppRouter } from '@/router';
import { defaultMemberships, otherBusinessId, otherStoreId, testMembership } from '@/test/fixtures';
import { endpointUrl, failEndpoint, okEndpoint, server } from '@/test/msw';
import { location, renderWithProviders } from '@/test/render';
import { t } from '@/test/translate';

const preview = {
  businessName: 'Cafe Nord',
  inviterName: 'Jonas Weber',
  emailMasked: 'm***@example.com',
  expired: false,
};

const accepted = {
  business: { id: otherBusinessId, displayName: 'Cafe Nord', status: 'active' },
  memberId: '0195f3a0-7b1c-7d2e-8f3a-4b5c6d7e8f91',
  isOwner: false,
  clockCode: 4321,
  hasPin: false,
  stores: [{ id: otherStoreId, name: 'Nord', role: 'worker', status: 'active' }],
};
beforeEach(() => {
  sessionStorage.clear();
});

function render(
  session: 'anonymous' | 'authenticated',
  route = '/invite?token=tok-1',
  memberships = defaultMemberships,
) {
  return renderWithProviders(<AppRouter />, { route, session, memberships });
}

describe('invitation acceptance', () => {
  test('logged out: shows the preview and links to log in and register with the invite as redirect', async () => {
    server.use(okEndpoint(endpoints.invitations.preview, preview));
    render('anonymous');
    expect(await screen.findByText(/Cafe Nord/)).toBeInTheDocument();
    expect(screen.getByText(/Jonas Weber/)).toBeInTheDocument();
    expect(screen.getByText(/m\*\*\*@example\.com/)).toBeInTheDocument();
    const redirect = encodeURIComponent('/invite?token=tok-1');
    expect(screen.getByRole('link', { name: t('invitations:accept.logIn') })).toHaveAttribute(
      'href',
      `/login?redirect=${redirect}`,
    );
    expect(screen.getByRole('link', { name: t('invitations:accept.register') })).toHaveAttribute(
      'href',
      `/register?redirect=${redirect}`,
    );
  });

  test('logged in: joining accepts the token and opens the new store', async () => {
    let body: unknown;
    server.use(
      okEndpoint(endpoints.invitations.preview, preview),
      http.post(endpointUrl(endpoints.invitations.accept), async ({ request }) => {
        body = await request.json();
        return HttpResponse.json(accepted);
      }),
    );
    const user = userEvent.setup();
    render('authenticated', '/invite?token=tok-1', [
      ...defaultMemberships,
      testMembership({
        businessId: otherBusinessId,
        name: 'Cafe Nord',
        stores: [{ id: otherStoreId, name: 'Nord' }],
      }),
    ]);
    await user.click(await screen.findByRole('button', { name: t('invitations:accept.action') }));
    await waitFor(() => {
      expect(location()).toBe(`/b/${otherBusinessId}/s/${otherStoreId}/dashboard`);
    });
    expect(body).toEqual({ token: 'tok-1' });
    expect(JSON.parse(localStorage.getItem('gf.lastContext') ?? 'null')).toEqual({
      businessId: otherBusinessId,
      storeId: otherStoreId,
    });
  });

  test('a different account sees the invited email and can switch account', async () => {
    server.use(
      okEndpoint(endpoints.invitations.preview, preview),
      failEndpoint(endpoints.invitations.accept, 403, 'INVITATION_EMAIL_MISMATCH'),
      okEndpoint(endpoints.auth.logout, {}),
    );
    const user = userEvent.setup();
    render('authenticated');
    await user.click(await screen.findByRole('button', { name: t('invitations:accept.action') }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      t('invitations:accept.wrongAccount', { email: preview.emailMasked }),
    );
    await user.click(screen.getByRole('button', { name: t('invitations:accept.switchAccount') }));
    expect(await screen.findByRole('link', { name: t('invitations:accept.logIn') })).toBeVisible();
  });

  test('a mismatch clears the stored invitation and offers the way to the own dashboard', async () => {
    sessionStorage.setItem('gf.pendingInvite', 'tok-1');
    server.use(
      okEndpoint(endpoints.invitations.preview, preview),
      failEndpoint(endpoints.invitations.accept, 403, 'INVITATION_EMAIL_MISMATCH'),
    );
    const user = userEvent.setup();
    render('authenticated');
    await user.click(await screen.findByRole('button', { name: t('invitations:accept.action') }));
    await screen.findByRole('alert');
    expect(sessionStorage.getItem('gf.pendingInvite')).toBeNull();
    await user.click(
      screen.getByRole('link', { name: t('app:invitationAccept.continueToDashboard') }),
    );
    await waitFor(() => {
      expect(location()).toMatch(/^\/b\/.+\/dashboard$/);
    });
  });

  test('an expired invitation is explained and cannot be accepted', async () => {
    server.use(okEndpoint(endpoints.invitations.preview, { ...preview, expired: true }));
    render('authenticated');
    expect(await screen.findByText(t('invitations:accept.expired'))).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: t('invitations:accept.action') }),
    ).not.toBeInTheDocument();
  });

  test.each([
    ['NOT_FOUND', 404],
    ['TOKEN_INVALID', 400],
  ])('an unknown, revoked or used token (%s) shows the not-valid state', async (code, status) => {
    server.use(failEndpoint(endpoints.invitations.preview, status, code));
    render('anonymous');
    expect(await screen.findByText(t('invitations:accept.notFound'))).toBeInTheDocument();
    expect(
      screen.queryByRole('link', { name: t('invitations:accept.logIn') }),
    ).not.toBeInTheDocument();
  });

  test('a link without a token shows the not-valid state', async () => {
    render('anonymous', '/invite');
    expect(await screen.findByText(t('invitations:accept.notFound'))).toBeInTheDocument();
  });

  test('the token survives sign-in through storage when the redirect was lost', async () => {
    sessionStorage.setItem('gf.pendingInvite', 'tok-1');
    server.use(okEndpoint(endpoints.invitations.preview, preview));
    render('authenticated', '/dashboard');
    await waitFor(() => {
      expect(location()).toBe('/invite?token=tok-1');
    });
  });

  test('clicking log in remembers the token for the verify-email detour', async () => {
    server.use(okEndpoint(endpoints.invitations.preview, preview));
    const user = userEvent.setup();
    render('anonymous');
    await user.click(await screen.findByRole('link', { name: t('invitations:accept.register') }));
    expect(sessionStorage.getItem('gf.pendingInvite')).toBe('tok-1');
  });

  test('login and register keep the invite redirect when switching between them', async () => {
    const redirect = encodeURIComponent('/invite?token=tok-1');
    renderWithProviders(<AppRouter />, {
      route: `/login?redirect=${redirect}`,
      session: 'anonymous',
    });
    expect(await screen.findByRole('link', { name: t('auth:login.noAccount') })).toHaveAttribute(
      'href',
      `/register?redirect=${redirect}`,
    );
  });
});
