import { endpoints } from '@kvnann/gastroflow-contracts';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { act } from '@testing-library/react';
import { toast } from 'sonner';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { i18n } from '@/lib/i18n';
import { sessionEvents } from '@/lib/session-events';
import {
  accessTokenFor,
  endpointUrl,
  failRefresh,
  okMe,
  okRefresh,
  server,
  testMe,
} from '@/test/msw';
import { api, tokenStore } from '@/lib/api';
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
            userId: testMe.id,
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

  test('stays loading while the refresh is pending', async () => {
    let release = (): void => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      http.post(endpointUrl(endpoints.auth.refresh), async () => {
        await gate;
        return HttpResponse.json({ code: 'UNAUTHENTICATED', message: 'no' }, { status: 401 });
      }),
    );
    renderWithProviders(<Probe />);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(screen.getByText('loading')).toBeInTheDocument();
    release();
    expect(await screen.findByText('anonymous')).toBeInTheDocument();
  });

  test('a 500 while restoring ends up anonymous', async () => {
    server.use(
      http.post(endpointUrl(endpoints.auth.refresh), () =>
        HttpResponse.json({ code: 'INTERNAL', message: 'boom' }, { status: 500 }),
      ),
    );
    renderWithProviders(<Probe />);
    expect(await screen.findByText('anonymous')).toBeInTheDocument();
  });

  test('a failing me request after refresh clears the token', async () => {
    server.use(
      okRefresh(),
      http.get(endpointUrl(endpoints.me.get), () =>
        HttpResponse.json({ code: 'INTERNAL', message: 'boom' }, { status: 500 }),
      ),
    );
    renderWithProviders(<Probe />);
    expect(await screen.findByText('anonymous')).toBeInTheDocument();
    expect(tokenStore.getAccessToken()).toBeNull();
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

  test('signOut drops a stored invitation token', async () => {
    sessionStorage.setItem('gf.pendingInvite', 'tok-1');
    server.use(
      okRefresh(),
      okMe(),
      http.post(endpointUrl(endpoints.auth.logout), () => new HttpResponse(null, { status: 204 })),
    );
    renderWithProviders(<Probe />);
    await screen.findByText('authenticated:Mia');
    await userEvent.click(screen.getByRole('button', { name: 'out' }));
    expect(await screen.findByText('anonymous')).toBeInTheDocument();
    expect(sessionStorage.getItem('gf.pendingInvite')).toBeNull();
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
          userId: testMe.id,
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
      http.get(endpointUrl(endpoints.me.get), ({ request }) => {
        language(request.headers.get('accept-language'));
        return HttpResponse.json({ ...testMe, locale: 'de' });
      }),
    );
    await i18n.changeLanguage('en');
    renderWithProviders(<Probe />);
    await screen.findByText('authenticated:Mia');
    expect(language).toHaveBeenCalledWith('en');
  });

  describe('state transitions during a pending restore', () => {
    function gatedRestore() {
      let release = (): void => undefined;
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      server.use(
        http.post(endpointUrl(endpoints.auth.refresh), async () => {
          await gate;
          return HttpResponse.json({
            userId: testMe.id,
            accessToken: accessTokenFor(testMe.id),
            accessTokenExpiresAt: '2030-01-01T00:00:00.000Z',
          });
        }),
        http.get(endpointUrl(endpoints.me.get), ({ request }) =>
          HttpResponse.json({
            ...testMe,
            firstName:
              request.headers.get('authorization') === 'Bearer signed-in-token' ? 'Noah' : 'Mia',
          }),
        ),
        http.post(
          endpointUrl(endpoints.auth.logout),
          () => new HttpResponse(null, { status: 204 }),
        ),
      );
      return async () => {
        release();
        await act(async () => {
          await new Promise((resolve) => setTimeout(resolve, 50));
        });
      };
    }

    test('signOut keeps the session anonymous', async () => {
      const finish = gatedRestore();
      renderWithProviders(<Probe />);
      await userEvent.click(screen.getByRole('button', { name: 'out' }));
      expect(await screen.findByText('anonymous')).toBeInTheDocument();
      await finish();
      expect(screen.getByText('anonymous')).toBeInTheDocument();
    });

    test('an expiry keeps the session anonymous', async () => {
      const finish = gatedRestore();
      renderWithProviders(<Probe />);
      act(() => {
        sessionEvents.emit('expired');
      });
      expect(await screen.findByText('anonymous')).toBeInTheDocument();
      await finish();
      expect(screen.getByText('anonymous')).toBeInTheDocument();
    });

    test('signIn wins over the restore result', async () => {
      const finish = gatedRestore();
      renderWithProviders(<Probe />);
      await userEvent.click(screen.getByRole('button', { name: 'in' }));
      expect(await screen.findByText('authenticated:Noah')).toBeInTheDocument();
      await finish();
      expect(screen.getByText('authenticated:Noah')).toBeInTheDocument();
    });
  });

  test('an expiry clears cached data', async () => {
    const { queryClient } = renderWithProviders(<Probe />, { session: 'authenticated' });
    await screen.findByText('authenticated:Mia');
    queryClient.setQueryData(['cached'], 1);
    act(() => {
      sessionEvents.emit('expired');
    });
    expect(queryClient.getQueryData(['cached'])).toBeUndefined();
  });

  test('signIn clears data cached for the previous identity', async () => {
    server.use(failRefresh(401), okMe({ firstName: 'Noah' }));
    const { queryClient } = renderWithProviders(<Probe />);
    await screen.findByText('anonymous');
    queryClient.setQueryData(['cached'], 1);
    await userEvent.click(screen.getByRole('button', { name: 'in' }));
    await screen.findByText('authenticated:Noah');
    expect(queryClient.getQueryData(['cached'])).toBeUndefined();
  });

  test('a profile response landing while the logout request is pending is not applied', async () => {
    const user = userEvent.setup();
    server.use(
      okRefresh(),
      okMe(),
      http.post(endpointUrl(endpoints.auth.logout), async () => {
        await delay(150);
        return HttpResponse.json({});
      }),
    );
    function PatchProbe() {
      const session = useSession();
      return (
        <button
          type="button"
          onClick={() => {
            if (session.status === 'authenticated') {
              void session.signOut();
              const applied = session.applyMe({ ...session.me, locale: 'en' });
              if (applied) void i18n.changeLanguage('en');
            }
          }}
        >
          race
        </button>
      );
    }
    renderWithProviders(<PatchProbe />);
    await i18n.changeLanguage('de');
    await user.click(await screen.findByRole('button', { name: 'race' }));
    await delay(50);
    expect(i18n.language).toBe('de');
  });

  test('a sign-in during a pending logout ends authenticated with the new token', async () => {
    const user = userEvent.setup();
    server.use(
      okRefresh(),
      okMe({ firstName: 'Newer' }),
      http.post(endpointUrl(endpoints.auth.logout), async () => {
        await delay(100);
        return HttpResponse.json({});
      }),
    );
    function RelogProbe() {
      const session = useSession();
      return (
        <>
          <p>{session.status === 'authenticated' ? session.me.firstName : session.status}</p>
          <button
            type="button"
            onClick={() => {
              void session.signOut();
              void session.signIn({
                userId: testMe.id,
                accessToken: 'new-token',
                accessTokenExpiresAt: '2030-01-01T00:00:00.000Z',
              });
            }}
          >
            relogin
          </button>
        </>
      );
    }
    renderWithProviders(<RelogProbe />);
    await user.click(await screen.findByRole('button', { name: 'relogin' }));
    expect(await screen.findByText('Newer')).toBeInTheDocument();
    await delay(200);
    expect(screen.getByText('Newer')).toBeInTheDocument();
    expect(tokenStore.getAccessToken()).toBe('new-token');
  });

  test('a restore superseded by a sign-out does not switch the language', async () => {
    let release = (): void => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      http.post(endpointUrl(endpoints.auth.refresh), async () => {
        await gate;
        return HttpResponse.json({
          userId: testMe.id,
          accessToken: accessTokenFor(testMe.id),
          accessTokenExpiresAt: '2030-01-01T00:00:00.000Z',
        });
      }),
      okMe({ locale: 'en' }),
      http.post(endpointUrl(endpoints.auth.logout), () => new HttpResponse(null, { status: 204 })),
    );
    renderWithProviders(<Probe />);
    await userEvent.click(screen.getByRole('button', { name: 'out' }));
    release();
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(screen.getByText('anonymous')).toBeInTheDocument();
    expect(i18n.language).toBe('de');
  });
});

const jonas = { ...testMe, id: '0195f3a0-7b1c-7d2e-8f3a-000000000002', firstName: 'Jonas' };

/** Answers `me` for whichever user the bearer token belongs to. */
function meByToken() {
  return http.get(endpointUrl(endpoints.me.get), ({ request }) =>
    HttpResponse.json(
      request.headers.get('authorization') === `Bearer ${accessTokenFor(jonas.id)}`
        ? jonas
        : testMe,
    ),
  );
}

describe('SessionProvider across tabs', () => {
  const channels: BroadcastChannel[] = [];

  /** Stands in for another tab of the same origin. */
  function otherTab(): { messages: unknown[]; post: (message: unknown) => void } {
    const channel = new BroadcastChannel('gf.session');
    channels.push(channel);
    const messages: unknown[] = [];
    channel.onmessage = (event: MessageEvent<unknown>) => {
      messages.push(event.data);
    };
    return {
      messages,
      post: (message) => {
        channel.postMessage(message);
      },
    };
  }

  afterEach(() => {
    for (const channel of channels.splice(0)) channel.close();
  });

  test('a sign-out in another tab ends this session without a logout request', async () => {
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

    otherTab().post({ type: 'signedOut' });

    expect(await screen.findByText('anonymous')).toBeInTheDocument();
    expect(queryClient.getQueryData(['cached'])).toBeUndefined();
    expect(tokenStore.getAccessToken()).toBeNull();
    expect(logout).not.toHaveBeenCalled();
  });

  test('a sign-in of another user in another tab replaces this identity', async () => {
    let refreshes = 0;
    server.use(
      http.post(endpointUrl(endpoints.auth.refresh), () => {
        refreshes += 1;
        return HttpResponse.json({
          userId: refreshes === 1 ? testMe.id : jonas.id,
          accessToken: accessTokenFor(refreshes === 1 ? testMe.id : jonas.id),
          accessTokenExpiresAt: '2030-01-01T00:00:00.000Z',
        });
      }),
      meByToken(),
    );
    const { queryClient } = renderWithProviders(<Probe />);
    await screen.findByText('authenticated:Mia');
    queryClient.setQueryData(['cached'], 1);

    otherTab().post({ type: 'signedIn', userId: jonas.id });

    expect(await screen.findByText('authenticated:Jonas')).toBeInTheDocument();
    expect(queryClient.getQueryData(['cached'])).toBeUndefined();
    expect(tokenStore.getAccessToken()).toBe(accessTokenFor(jonas.id));
  });

  test('a sign-in of the same user in another tab changes nothing', async () => {
    const refresh = vi.fn();
    server.use(
      http.post(endpointUrl(endpoints.auth.refresh), () => {
        refresh();
        return HttpResponse.json({
          userId: testMe.id,
          accessToken: accessTokenFor(testMe.id),
          accessTokenExpiresAt: '2030-01-01T00:00:00.000Z',
        });
      }),
      okMe(),
    );
    const { queryClient } = renderWithProviders(<Probe />);
    await screen.findByText('authenticated:Mia');
    queryClient.setQueryData(['cached'], 1);
    const tab = otherTab();
    tab.post({ type: 'signedIn', userId: testMe.id });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
    });

    expect(screen.getByText('authenticated:Mia')).toBeInTheDocument();
    expect(refresh).toHaveBeenCalledOnce();
    expect(queryClient.getQueryData(['cached'])).toBe(1);
  });

  test('signing in and out tells other tabs the event and user id only', async () => {
    server.use(
      failRefresh(401),
      okMe(),
      http.post(endpointUrl(endpoints.auth.logout), () => new HttpResponse(null, { status: 204 })),
    );
    const tab = otherTab();
    renderWithProviders(<Probe />);
    await screen.findByText('anonymous');

    await userEvent.click(screen.getByRole('button', { name: 'in' }));
    await screen.findByText('authenticated:Mia');
    await userEvent.click(screen.getByRole('button', { name: 'out' }));
    await screen.findByText('anonymous');

    await waitFor(() => {
      expect(tab.messages).toEqual([
        { type: 'signedIn', userId: testMe.id },
        { type: 'signedOut' },
      ]);
    });
  });

  test('a sign-out that another tab superseded does not sign the other tabs out', async () => {
    let release = (): void => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let refreshes = 0;
    server.use(
      http.post(endpointUrl(endpoints.auth.refresh), () => {
        refreshes += 1;
        const userId = refreshes === 1 ? testMe.id : jonas.id;
        return HttpResponse.json({
          userId,
          accessToken: accessTokenFor(userId),
          accessTokenExpiresAt: '2030-01-01T00:00:00.000Z',
        });
      }),
      meByToken(),
      http.post(endpointUrl(endpoints.auth.logout), async () => {
        await gate;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const tab = otherTab();
    renderWithProviders(<Probe />);
    await screen.findByText('authenticated:Mia');

    await userEvent.click(screen.getByRole('button', { name: 'out' }));
    tab.post({ type: 'signedIn', userId: jonas.id });
    await screen.findByText('authenticated:Jonas');
    release();
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
    });

    expect(tab.messages).not.toContainEqual({ type: 'signedOut' });
    expect(screen.getByText('authenticated:Jonas')).toBeInTheDocument();
  });

  test('a restore overtaken by a sign-out in another tab keeps no access token', async () => {
    let release = (): void => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      http.post(endpointUrl(endpoints.auth.refresh), async () => {
        await gate;
        return HttpResponse.json({
          userId: testMe.id,
          accessToken: accessTokenFor(testMe.id),
          accessTokenExpiresAt: '2030-01-01T00:00:00.000Z',
        });
      }),
      okMe(),
    );
    const tab = otherTab();
    renderWithProviders(<Probe />);
    await screen.findByText('loading');

    tab.post({ type: 'signedOut' });
    await screen.findByText('anonymous');
    release();
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
    });

    expect(screen.getByText('anonymous')).toBeInTheDocument();
    expect(tokenStore.getAccessToken()).toBeNull();
  });

  test('toasts of the previous identity are dismissed when another user takes over', async () => {
    let refreshes = 0;
    server.use(
      http.post(endpointUrl(endpoints.auth.refresh), () => {
        refreshes += 1;
        const userId = refreshes === 1 ? testMe.id : jonas.id;
        return HttpResponse.json({
          userId,
          accessToken: accessTokenFor(userId),
          accessTokenExpiresAt: '2030-01-01T00:00:00.000Z',
        });
      }),
      meByToken(),
    );
    renderWithProviders(<Probe />);
    await screen.findByText('authenticated:Mia');
    act(() => {
      toast('Error of the previous identity', { duration: Infinity });
    });
    expect(await screen.findByText('Error of the previous identity')).toBeInTheDocument();

    otherTab().post({ type: 'signedIn', userId: jonas.id });
    await screen.findByText('authenticated:Jonas');

    await waitFor(() => {
      expect(screen.queryByText('Error of the previous identity')).not.toBeInTheDocument();
    });
  });

  test('without BroadcastChannel a sign-out in another tab arrives through storage', async () => {
    vi.stubGlobal('BroadcastChannel', undefined);
    try {
      renderWithProviders(<Probe />, { session: 'authenticated' });
      await screen.findByText('authenticated:Mia');
      act(() => {
        window.dispatchEvent(
          new StorageEvent('storage', {
            key: 'gf.session.event',
            newValue: JSON.stringify({ type: 'signedOut' }),
          }),
        );
      });
      expect(await screen.findByText('anonymous')).toBeInTheDocument();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('SessionProvider identity check after a refresh', () => {
  test('tokens of another user drop this identity instead of retrying as that user', async () => {
    let refreshes = 0;
    const patches: (string | null)[] = [];
    server.use(
      http.post(endpointUrl(endpoints.auth.refresh), () => {
        refreshes += 1;
        return HttpResponse.json({
          userId: refreshes === 1 ? testMe.id : jonas.id,
          accessToken: accessTokenFor(refreshes === 1 ? testMe.id : jonas.id),
          accessTokenExpiresAt: '2030-01-01T00:00:00.000Z',
        });
      }),
      meByToken(),
      http.patch(endpointUrl(endpoints.me.update), ({ request }) => {
        patches.push(request.headers.get('authorization'));
        return HttpResponse.json({ code: 'UNAUTHENTICATED', message: 'expired' }, { status: 401 });
      }),
    );
    const { queryClient } = renderWithProviders(<Probe />);
    await screen.findByText('authenticated:Mia');
    queryClient.setQueryData(['cached'], 1);

    let failure: unknown;
    await act(async () => {
      failure = await api.call(endpoints.me.update, { body: { firstName: 'Changed' } }).then(
        () => null,
        (error: unknown) => error,
      );
    });

    expect(failure).toBeInstanceOf(Error);
    expect(patches).toEqual([`Bearer ${accessTokenFor(testMe.id)}`]);
    expect(await screen.findByText('authenticated:Jonas')).toBeInTheDocument();
    expect(queryClient.getQueryData(['cached'])).toBeUndefined();
  });

  test('a refresh for the same user keeps the session', async () => {
    let patches = 0;
    server.use(
      okRefresh(),
      okMe(),
      http.patch(endpointUrl(endpoints.me.update), () => {
        patches += 1;
        return patches === 1
          ? HttpResponse.json({ code: 'UNAUTHENTICATED', message: 'expired' }, { status: 401 })
          : HttpResponse.json(testMe);
      }),
    );
    const { queryClient } = renderWithProviders(<Probe />);
    await screen.findByText('authenticated:Mia');
    queryClient.setQueryData(['cached'], 1);
    await act(async () => {
      await api.call(endpoints.me.update, { body: { firstName: 'Mia' } });
    });
    expect(patches).toBe(2);
    expect(screen.getByText('authenticated:Mia')).toBeInTheDocument();
    expect(queryClient.getQueryData(['cached'])).toBe(1);
  });
});
