import { endpoints } from '@kvnann/gastroflow-contracts';
import { act, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, test } from 'vitest';
import { endpointUrl, server } from '@/test/msw';
import { sessionEvents } from '@/lib/session-events';
import { location, renderWithProviders } from '@/test/render';
import { t } from '@/test/translate';
import { AppRouter } from '@/router';

describe('_app layout route', () => {
  test('anonymous user is sent to login with redirect', async () => {
    renderWithProviders(<AppRouter />, { route: '/dashboard', session: 'anonymous' });
    await waitFor(() => {
      expect(location()).toBe('/login?redirect=%2Fdashboard');
    });
  });

  test('shows a spinner while the session loads and does not redirect', async () => {
    // The refresh request is single-flight across the module, so it must settle before the test ends.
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
    renderWithProviders(<AppRouter />, { route: '/dashboard' });
    expect(await screen.findByRole('status', { name: t('common:loading') })).toBeInTheDocument();
    expect(location()).toBe('/dashboard');
    release();
    await waitFor(() => {
      expect(location()).toBe('/login?redirect=%2Fdashboard');
    });
  });

  test('authenticated user sees the dashboard greeting', async () => {
    renderWithProviders(<AppRouter />, { route: '/dashboard', session: 'authenticated' });
    expect(await screen.findByText(t('home:greeting', { firstName: 'Mia' }))).toBeInTheDocument();
    expect(screen.getByText(t('home:empty'))).toBeInTheDocument();
  });

  test('/ redirects to the dashboard', async () => {
    renderWithProviders(<AppRouter />, { route: '/', session: 'authenticated' });
    await waitFor(() => {
      expect(location()).toBe('/dashboard');
    });
  });

  test('session expiry keeps the current path in the redirect and toasts once', async () => {
    renderWithProviders(<AppRouter />, { route: '/dashboard?tab=1', session: 'authenticated' });
    await screen.findByText(t('home:empty'));
    act(() => {
      sessionEvents.emit('expired');
      sessionEvents.emit('expired');
    });
    await waitFor(() => {
      expect(location()).toBe('/login?redirect=%2Fdashboard%3Ftab%3D1');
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
