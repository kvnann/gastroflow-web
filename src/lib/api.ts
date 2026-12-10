import { createApiClient, createMemoryTokenStore } from '@kvnann/gastroflow-contracts';
import { resolveLocale } from '@kvnann/gastroflow-i18n';
import { getConfig } from '@/config';
import { i18n } from './i18n';
import { sessionEvents } from './session-events';

// Tokens stay in memory only; the refresh token lives in the httpOnly cookie.
export const tokenStore = createMemoryTokenStore();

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
