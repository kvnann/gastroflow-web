const KEY = 'gf.pendingInvite';

/**
 * The invitation token is kept in sessionStorage (this tab only, gone when it closes) so it
 * survives the register, verify-email and login detour when the redirect parameter is lost.
 */
export function readPendingInvite(): string | null {
  try {
    return sessionStorage.getItem(KEY);
  } catch {
    return null;
  }
}

export function writePendingInvite(token: string): void {
  try {
    sessionStorage.setItem(KEY, token);
  } catch {
    // The redirect parameter still carries the token.
  }
}

export function clearPendingInvite(): void {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Nothing stored.
  }
}

/** In-app path of the acceptance page for a token; the token is encoded so it cannot add parameters. */
export function invitePath(token: string): string {
  return `/invite?token=${encodeURIComponent(token)}`;
}
