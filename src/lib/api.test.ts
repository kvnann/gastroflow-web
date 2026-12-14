import { afterEach, describe, expect, test, vi } from 'vitest';
import { endpoints } from '@kvnann/gastroflow-contracts';
import { http, HttpResponse } from 'msw';
import { accessTokenFor, endpointUrl, okRefresh, server, testMe } from '@/test/msw';
import { api, bindTokenUser, IdentityChangedError, tokenStore } from './api';
import { sessionEvents } from './session-events';

const mia = testMe.id;
const jonas = '0195f3a0-0000-7000-8000-000000000002';

describe('refresh binding', () => {
  afterEach(async () => {
    vi.useRealTimers();
    await tokenStore.clear();
  });

  test('stores the tokens of a refresh while no user is bound', async () => {
    server.use(okRefresh(jonas));
    await expect(api.refreshSession()).resolves.toBe(true);
    expect(tokenStore.getAccessToken()).toBe(accessTokenFor(jonas));
  });

  test('stores the tokens of a refresh for the bound user', async () => {
    server.use(okRefresh(mia));
    bindTokenUser(mia);
    await expect(api.refreshSession()).resolves.toBe(true);
    expect(tokenStore.getAccessToken()).toBe(accessTokenFor(mia));
  });

  test('refuses tokens of another user, clears the store and reports the change', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    const changed = vi.fn();
    const off = sessionEvents.on('identityChanged', changed);
    server.use(okRefresh(jonas));
    bindTokenUser(mia);

    await expect(api.refreshSession()).rejects.toBeInstanceOf(IdentityChangedError);
    expect(tokenStore.getAccessToken()).toBeNull();
    expect(changed).not.toHaveBeenCalled();
    await vi.runAllTimersAsync();
    expect(changed).toHaveBeenCalledOnce();
    off();
  });

  test('rejects a refresh response without a user id and keeps no token', async () => {
    server.use(
      http.post(endpointUrl(endpoints.auth.refresh), () =>
        HttpResponse.json({
          accessToken: 'opaque',
          accessTokenExpiresAt: '2030-01-01T00:00:00.000Z',
        }),
      ),
    );
    bindTokenUser(mia);
    await expect(api.refreshSession()).rejects.toThrow();
    expect(tokenStore.getAccessToken()).toBeNull();
  });

  test('does not reuse the user id of an earlier refresh for tokens set directly', async () => {
    server.use(okRefresh(mia));
    await api.refreshSession();
    bindTokenUser(mia);
    await expect(tokenStore.setTokens({ accessToken: 'x' })).rejects.toBeInstanceOf(
      IdentityChangedError,
    );
  });

  test('clearing the store releases the bound user', async () => {
    bindTokenUser(mia);
    await tokenStore.clear();
    await tokenStore.setTokens({ accessToken: accessTokenFor(jonas) });
    expect(tokenStore.getAccessToken()).toBe(accessTokenFor(jonas));
  });
});
