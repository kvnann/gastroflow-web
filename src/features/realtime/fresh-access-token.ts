import { isExpiring } from '@/lib/access-token-expiry';
import { api, tokenStore } from '@/lib/api';

/**
 * A token valid for a handshake: the current one, or a refreshed one when it is (nearly)
 * expired or `force` is set. Without a token nothing is refreshed: the session has ended, and the
 * still-valid refresh cookie must not bring it back. `force` is used after the server refused a
 * handshake, because the client clock cannot tell that the token has expired for the server.
 */
export async function freshAccessToken(force = false): Promise<string | null> {
  const token = tokenStore.getAccessToken();
  if (token === null || (!force && !isExpiring(token))) return token;
  try {
    if (!(await api.refreshSession())) return null;
  } catch {
    return null;
  }
  return tokenStore.getAccessToken();
}
