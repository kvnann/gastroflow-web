const SKEW_MS = 15_000;

/**
 * Whether a JWT access token is expired or about to be. The expiry is only read to decide
 * when to refresh; the server remains the authority. Tokens that cannot be read count as valid.
 */
export function isExpiring(token: string, now: number = Date.now()): boolean {
  const payload = token.split('.')[1];
  if (payload === undefined) return false;
  try {
    const json: unknown = JSON.parse(atob(payload.replaceAll('-', '+').replaceAll('_', '/')));
    if (typeof json !== 'object' || json === null || !('exp' in json)) return false;
    return typeof json.exp === 'number' && json.exp * 1000 - SKEW_MS <= now;
  } catch {
    return false;
  }
}
