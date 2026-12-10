import {
  createApiClient,
  createMemoryTokenStore,
  type TokenStore,
} from '@kvnann/gastroflow-contracts';
import { resolveLocale } from '@kvnann/gastroflow-i18n';
import { getConfig } from '@/config';
import { accessTokenSubject } from './access-token';
import { i18n } from './i18n';
import { sessionEvents } from './session-events';

/** A refresh returned tokens of another user; the request that triggered it is not retried. */
export class IdentityChangedError extends Error {
  constructor() {
    super('The session now belongs to a different user');
    this.name = 'IdentityChangedError';
  }
}

// Tokens stay in memory only; the refresh token lives in the httpOnly cookie.
const memory = createMemoryTokenStore();
let boundUserId: string | null = null;

/**
 * Binds the token store to the signed-in user. The refresh cookie is shared by all tabs, so
 * another tab's sign-in can make the next refresh return someone else's session; such tokens
 * are refused instead of letting this tab act as that user under the previous user's screen.
 */
export function bindTokenUser(userId: string | null): void {
  boundUserId = userId;
}

export const tokenStore: TokenStore = {
  getAccessToken: () => memory.getAccessToken(),
  getRefreshToken: () => memory.getRefreshToken(),
  setTokens: (tokens) => {
    if (boundUserId !== null && accessTokenSubject(tokens.accessToken) !== boundUserId) {
      boundUserId = null;
      void memory.clear();
      // Deferred until the refresh that carried the tokens has settled, so a restore started by
      // the listener begins a new refresh instead of joining the rejected one.
      setTimeout(() => {
        sessionEvents.emit('identityChanged');
      }, 0);
      return Promise.reject(new IdentityChangedError());
    }
    return memory.setTokens(tokens);
  },
  clear: () => {
    boundUserId = null;
    return memory.clear();
  },
};

export const api = createApiClient({
  baseUrl: getConfig().apiUrl,
  clientKind: 'web',
  tokenStore,
  // Resolved per call: the client would otherwise capture the global fetch at import time.
  fetchFn: (input, init) => fetch(input, init),
  locale: () => resolveLocale(i18n.language),
  onSessionExpired: () => {
    sessionEvents.emit('expired');
  },
});
