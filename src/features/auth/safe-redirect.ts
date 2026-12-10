const FALLBACK = '/dashboard';

function hasForbiddenCharacter(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    // Control characters and backslashes are normalised by some browsers into path separators.
    if (code <= 0x1f || code === 0x7f || code === 0x5c) return true;
  }
  return false;
}

/**
 * Returns `target` when it is a same-origin path, otherwise `/dashboard`.
 * Guards the post-login redirect against open-redirect links.
 */
export function safeRedirect(target: string | undefined): string {
  if (!target?.startsWith('/') || target.startsWith('//')) return FALLBACK;
  if (hasForbiddenCharacter(target)) return FALLBACK;
  return target;
}
