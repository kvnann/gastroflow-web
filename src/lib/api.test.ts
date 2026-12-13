import { afterEach, describe, expect, test, vi } from 'vitest';
import { accessTokenFor } from '@/test/msw';
import { bindTokenUser, IdentityChangedError, tokenStore } from './api';
import { sessionEvents } from './session-events';

const mia = '0195f3a0-0000-7000-8000-000000000001';
const jonas = '0195f3a0-0000-7000-8000-000000000002';

describe('tokenStore', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  test('stores any tokens while no user is bound', async () => {
    await tokenStore.setTokens({ accessToken: accessTokenFor(jonas) });
    expect(tokenStore.getAccessToken()).toBe(accessTokenFor(jonas));
  });

  test('stores tokens of the bound user', async () => {
    bindTokenUser(mia);
    await tokenStore.setTokens({ accessToken: accessTokenFor(mia) });
    expect(tokenStore.getAccessToken()).toBe(accessTokenFor(mia));
  });

  test('refuses tokens of another user, clears the store and reports the change', async () => {
    vi.useFakeTimers();
    const changed = vi.fn();
    const off = sessionEvents.on('identityChanged', changed);
    bindTokenUser(mia);
    await tokenStore.setTokens({ accessToken: accessTokenFor(mia) });

    await expect(
      tokenStore.setTokens({ accessToken: accessTokenFor(jonas) }),
    ).rejects.toBeInstanceOf(IdentityChangedError);
    expect(tokenStore.getAccessToken()).toBeNull();
    // Reported only once the refresh that carried the tokens has settled.
    expect(changed).not.toHaveBeenCalled();
    await vi.runAllTimersAsync();
    expect(changed).toHaveBeenCalledOnce();
    off();
  });

  test('refuses a token whose subject cannot be read while a user is bound', async () => {
    bindTokenUser(mia);
    await expect(tokenStore.setTokens({ accessToken: 'opaque-token' })).rejects.toBeInstanceOf(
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
