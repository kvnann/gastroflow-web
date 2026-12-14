import { beforeEach, describe, expect, test, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  token: null as string | null,
  refreshSession: vi.fn<() => Promise<boolean>>(),
}));

vi.mock('@/lib/api', () => ({
  api: { refreshSession: mocks.refreshSession },
  tokenStore: { getAccessToken: () => mocks.token },
}));

import { freshAccessToken } from './fresh-access-token';

const tokenWithExp = (exp: number): string => `h.${btoa(JSON.stringify({ exp }))}.s`;
const inSeconds = (seconds: number): string =>
  tokenWithExp(Math.floor(Date.now() / 1000) + seconds);

beforeEach(() => {
  mocks.token = null;
  mocks.refreshSession.mockReset();
});

describe('freshAccessToken', () => {
  test('a valid token is used as it is', async () => {
    mocks.token = inSeconds(600);
    expect(await freshAccessToken()).toBe(mocks.token);
    expect(mocks.refreshSession).not.toHaveBeenCalled();
  });

  test('an expiring token is refreshed once and the new one is returned', async () => {
    mocks.token = inSeconds(5);
    mocks.refreshSession.mockImplementation(() => {
      mocks.token = 'renewed';
      return Promise.resolve(true);
    });
    expect(await freshAccessToken()).toBe('renewed');
    expect(mocks.refreshSession).toHaveBeenCalledTimes(1);
  });

  test('a forced refresh ignores the expiry the client can see', async () => {
    mocks.token = inSeconds(600);
    mocks.refreshSession.mockImplementation(() => {
      mocks.token = 'renewed';
      return Promise.resolve(true);
    });
    expect(await freshAccessToken(true)).toBe('renewed');
    expect(mocks.refreshSession).toHaveBeenCalledTimes(1);
  });

  test('without a token nothing is refreshed, even when forced', async () => {
    expect(await freshAccessToken()).toBeNull();
    expect(await freshAccessToken(true)).toBeNull();
    expect(mocks.refreshSession).not.toHaveBeenCalled();
  });

  test('a refused or failed refresh yields no token', async () => {
    mocks.token = inSeconds(5);
    mocks.refreshSession.mockResolvedValueOnce(false);
    expect(await freshAccessToken()).toBeNull();
    mocks.refreshSession.mockRejectedValueOnce(new Error('network'));
    expect(await freshAccessToken()).toBeNull();
  });
});
