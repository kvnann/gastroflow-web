import { endpoints } from '@kvnann/gastroflow-contracts';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { describe, expect, test, vi } from 'vitest';
import { i18n } from '@/lib/i18n';
import { sessionEvents } from '@/lib/session-events';
import { endpointUrl, failRefresh, okMe, okRefresh, server, testApiUrl, testMe } from '@/test/msw';
import { renderWithProviders } from '@/test/render';
import { useSession } from './use-session';

function Probe() {
  const session = useSession();
  return (
    <div>
      <p>
        {session.status === 'authenticated'
          ? `authenticated:${session.me.firstName}`
          : session.status}
      </p>
      <button type="button" onClick={() => void session.signOut()}>
        out
      </button>
      <button
        type="button"
        onClick={() =>
          void session.signIn({
            accessToken: 'signed-in-token',
            accessTokenExpiresAt: '2030-01-01T00:00:00.000Z',
          })
        }
      >
        in
      </button>
    </div>
  );
}

describe('SessionProvider', () => {
  test('restores a session from the refresh cookie', async () => {
    server.use(okRefresh(), okMe({ firstName: 'Mia', locale: 'en' }));
    renderWithProviders(<Probe />);
    expect(await screen.findByText('authenticated:Mia')).toBeInTheDocument();
    expect(i18n.language).toBe('en');
    expect(document.documentElement.lang).toBe('en');
  });

  test('no cookie means anonymous', async () => {
    server.use(failRefresh(401));
    renderWithProviders(<Probe />);
    expect(await screen.findByText('anonymous')).toBeInTheDocument();
  });

  test('stays loading until the refresh settles', () => {
    renderWithProviders(<Probe />, { session: 'loading' });
    expect(screen.getByText('loading')).toBeInTheDocument();
  });

  test('a server failure while restoring ends up anonymous', async () => {
    server.use(http.post(endpointUrl(endpoints.auth.refresh), () => HttpResponse.error()));
    renderWithProviders(<Probe />);
    expect(await screen.findByText('anonymous')).toBeInTheDocument();
  });

  test('signOut calls logout and clears state', async () => {
    const logout = vi.fn();
    server.use(
      okRefresh(),
      okMe(),
      http.post(endpointUrl(endpoints.auth.logout), () => {
        logout();
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const { queryClient } = renderWithProviders(<Probe />);
    await screen.findByText('authenticated:Mia');
    queryClient.setQueryData(['cached'], 1);

    await userEvent.click(screen.getByRole('button', { name: 'out' }));

    expect(await screen.findByText('anonymous')).toBeInTheDocument();
    expect(logout).toHaveBeenCalledOnce();
    expect(queryClient.getQueryData(['cached'])).toBeUndefined();
  });

  test('signOut still ends the session when logout is unreachable', async () => {
    server.use(
      okRefresh(),
      okMe(),
      http.post(endpointUrl(endpoints.auth.logout), () => HttpResponse.error()),
    );
    renderWithProviders(<Probe />);
    await screen.findByText('authenticated:Mia');
    await userEvent.click(screen.getByRole('button', { name: 'out' }));
    expect(await screen.findByText('anonymous')).toBeInTheDocument();
  });

  test('signIn stores the token, loads me and switches locale', async () => {
    const authorization = vi.fn();
    server.use(
      failRefresh(401),
      http.get(endpointUrl(endpoints.me.get), ({ request }) => {
        authorization(request.headers.get('authorization'));
        return HttpResponse.json({ ...testMe, locale: 'en', firstName: 'Noah' });
      }),
    );
    renderWithProviders(<Probe />);
    await screen.findByText('anonymous');
    await userEvent.click(screen.getByRole('button', { name: 'in' }));
    expect(await screen.findByText('authenticated:Noah')).toBeInTheDocument();
    expect(authorization).toHaveBeenCalledWith('Bearer signed-in-token');
    expect(i18n.language).toBe('en');
  });

  test('an expired session event returns to anonymous', async () => {
    renderWithProviders(<Probe />, { session: 'authenticated' });
    await screen.findByText('authenticated:Mia');
    sessionEvents.emit('expired');
    await waitFor(() => {
      expect(screen.getByText('anonymous')).toBeInTheDocument();
    });
  });

  test('a StrictMode double mount sends one refresh request', async () => {
    const refresh = vi.fn();
    server.use(
      http.post(endpointUrl(endpoints.auth.refresh), () => {
        refresh();
        return HttpResponse.json({
          accessToken: 'test-access-token',
          accessTokenExpiresAt: '2030-01-01T00:00:00.000Z',
        });
      }),
      okMe(),
    );
    renderWithProviders(<Probe />, { strict: true });
    expect(await screen.findByText('authenticated:Mia')).toBeInTheDocument();
    expect(refresh).toHaveBeenCalledOnce();
  });

  test('sends the UI language as Accept-Language', async () => {
    const language = vi.fn();
    server.use(
      okRefresh(),
      http.get(`${testApiUrl}/v1/me`, ({ request }) => {
        language(request.headers.get('accept-language'));
        return HttpResponse.json({ ...testMe, locale: 'de' });
      }),
    );
    await i18n.changeLanguage('en');
    renderWithProviders(<Probe />);
    await screen.findByText('authenticated:Mia');
    expect(language).toHaveBeenCalledWith('en');
  });
});
