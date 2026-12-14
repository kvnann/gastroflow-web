import { endpoints } from '@kvnann/gastroflow-contracts';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { beforeEach, describe, expect, test } from 'vitest';
import { endpointUrl, okEndpoint, okMe, server, testTokens } from '@/test/msw';
import { useSession } from '@/features/session/use-session';
import { sessionEvents } from '@/lib/session-events';
import { location, renderWithProviders } from '@/test/render';
import { okStoreGet, storePath, testStore, storeId } from '@/test/fixtures';
import { okEmptyDashboard } from '@/test/shifts';
import { t } from '@/test/translate';
import { AppRouter } from '@/router';

function SessionProbe() {
  const { signOut } = useSession();
  return (
    <button type="button" onClick={() => void signOut()}>
      probe-sign-out
    </button>
  );
}

describe('_app layout route', () => {
  beforeEach(() => {
    server.use(okStoreGet([testStore({ id: storeId })]), ...okEmptyDashboard());
  });

  test('after expiry, signing in returns to the page the user was on', async () => {
    const user = userEvent.setup();
    renderWithProviders(<AppRouter />, { route: `${storePath()}?tab=1`, session: 'authenticated' });
    await screen.findByText(t('home:dashboard.noShiftsToday'));
    act(() => {
      sessionEvents.emit('expired');
    });
    await waitFor(() => {
      expect(location()).toBe(`/login?redirect=${encodeURIComponent(`${storePath()}?tab=1`)}`);
    });
    server.use(
      http.post(endpointUrl(endpoints.auth.login), () => HttpResponse.json(testTokens)),
      okMe(),
    );
    await user.type(
      await screen.findByLabelText(t('auth:login.email')),
      'mia.schneider@example.com',
    );
    await user.type(screen.getByLabelText(t('auth:login.password')), 'correct horse battery');
    await user.click(screen.getByRole('button', { name: t('auth:login.submit') }));
    await waitFor(() => {
      expect(location()).toBe(`${storePath()}?tab=1`);
    });
  });

  test('after expiry, a different user signing in does not get the previous page', async () => {
    const user = userEvent.setup();
    renderWithProviders(<AppRouter />, { route: `${storePath()}?tab=1`, session: 'authenticated' });
    await screen.findByText(t('home:dashboard.noShiftsToday'));
    act(() => {
      sessionEvents.emit('expired');
    });
    await waitFor(() => {
      expect(location()).toBe(`/login?redirect=${encodeURIComponent(`${storePath()}?tab=1`)}`);
    });
    const jonasId = '0195f3a0-7b1c-7d2e-8f3a-000000000002';
    server.use(
      http.post(endpointUrl(endpoints.auth.login), () =>
        HttpResponse.json({ ...testTokens, userId: jonasId }),
      ),
      okMe({ id: jonasId, firstName: 'Jonas' }),
    );
    await user.type(await screen.findByLabelText(t('auth:login.email')), 'jonas@example.com');
    await user.type(screen.getByLabelText(t('auth:login.password')), 'correct horse battery');
    await user.click(screen.getByRole('button', { name: t('auth:login.submit') }));
    await waitFor(() => {
      expect(location()).toBe(storePath());
    });
  });

  test('an explicit sign-out goes to plain login without a redirect', async () => {
    const user = userEvent.setup();
    server.use(okEndpoint(endpoints.auth.logout));
    renderWithProviders(<AppRouter />, {
      route: `${storePath()}?tab=1`,
      session: 'authenticated',
      alongside: <SessionProbe />,
    });
    await screen.findByText(t('home:dashboard.noShiftsToday'));
    await user.click(screen.getByRole('button', { name: 'probe-sign-out' }));
    await waitFor(() => {
      expect(location()).toBe('/login');
    });
  });

  test('a sign-out in another tab sends this tab to plain login', async () => {
    renderWithProviders(<AppRouter />, { route: '/account', session: 'authenticated' });
    await screen.findByRole('heading', { level: 1, name: t('account:title') });
    const otherTab = new BroadcastChannel('gf.session');
    try {
      otherTab.postMessage({ type: 'signedOut' });
      await waitFor(() => {
        expect(location()).toBe('/login');
      });
      expect(screen.queryByText(t('common:sessionExpired'))).not.toBeInTheDocument();
    } finally {
      otherTab.close();
    }
  });

  test('anonymous user is sent to login with redirect', async () => {
    renderWithProviders(<AppRouter />, { route: '/dashboard', session: 'anonymous' });
    await waitFor(() => {
      expect(location()).toBe('/login?redirect=%2Fdashboard');
    });
  });

  test('shows a spinner while the session loads and does not redirect', async () => {
    // The refresh request is single-flight across the module, so it must settle even if an assertion fails.
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      http.post(endpointUrl(endpoints.auth.refresh), async () => {
        await gate;
        return HttpResponse.json({ code: 'UNAUTHENTICATED', message: 'x' }, { status: 401 });
      }),
    );
    try {
      renderWithProviders(<AppRouter />, { route: '/dashboard' });
      expect(await screen.findByRole('status', { name: t('common:loading') })).toBeInTheDocument();
      expect(location()).toBe('/dashboard');
    } finally {
      release();
    }
    await waitFor(() => {
      expect(location()).toBe('/login?redirect=%2Fdashboard');
    });
  });

  test('authenticated user sees the dashboard greeting', async () => {
    renderWithProviders(<AppRouter />, { route: '/dashboard', session: 'authenticated' });
    expect(await screen.findByText(t('home:greeting', { firstName: 'Mia' }))).toBeInTheDocument();
    expect(await screen.findByText(t('home:dashboard.noShiftsToday'))).toBeInTheDocument();
  });

  test('/ redirects to the dashboard', async () => {
    renderWithProviders(<AppRouter />, { route: '/', session: 'authenticated' });
    await waitFor(() => {
      expect(location()).toBe(storePath());
    });
  });

  test('session expiry keeps the current path in the redirect and toasts once', async () => {
    renderWithProviders(<AppRouter />, { route: `${storePath()}?tab=1`, session: 'authenticated' });
    await screen.findByText(t('home:dashboard.noShiftsToday'));
    act(() => {
      sessionEvents.emit('expired');
      sessionEvents.emit('expired');
    });
    await waitFor(() => {
      expect(location()).toBe(`/login?redirect=${encodeURIComponent(`${storePath()}?tab=1`)}`);
    });
    expect(await screen.findAllByText(t('common:sessionExpired'))).toHaveLength(1);
  });

  test('a visitor who never signed in gets no expiry toast', async () => {
    renderWithProviders(<AppRouter />, { route: '/dashboard', session: 'anonymous' });
    await waitFor(() => {
      expect(location()).toBe('/login?redirect=%2Fdashboard');
    });
    expect(screen.queryByText(t('common:sessionExpired'))).not.toBeInTheDocument();
  });

  test('unknown routes show the not-found page with a link home', async () => {
    renderWithProviders(<AppRouter />, { route: '/nope', session: 'authenticated' });
    expect(await screen.findByText(t('common:notFound.title'))).toBeInTheDocument();
    expect(screen.getByRole('link', { name: t('common:notFound.home') })).toHaveAttribute(
      'href',
      '/',
    );
  });
});
