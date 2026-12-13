const FALLBACK = '/dashboard';

// Sending a signed-in user back to a sign-in page would redirect again, forever.
const PUBLIC_AUTH_PATHS = new Set([
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/verify-email',
]);

function hasForbiddenCharacter(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    // Control characters and backslashes are normalised by some browsers into path separators.
    if (code <= 0x1f || code === 0x7f || code === 0x5c) return true;
  }
  return false;
}

function isPublicAuthPath(target: string): boolean {
  const path = (target.split(/[?#]/, 1)[0] ?? '').replace(/\/+$/, '').toLowerCase();
  return PUBLIC_AUTH_PATHS.has(path);
}

/**
 * Returns `target` when it is a same-origin path to a page for signed-in users, otherwise
 * `/dashboard`. Guards the post-login redirect against open-redirect links and loops.
 */
export function safeRedirect(target: string | undefined): string {
  if (!target?.startsWith('/') || target.startsWith('//')) return FALLBACK;
  if (hasForbiddenCharacter(target)) return FALLBACK;
  if (isPublicAuthPath(target)) return FALLBACK;
  return target;
}
