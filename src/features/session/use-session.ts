import type { Me, TokenResponse } from '@kvnann/gastroflow-contracts';
import { createContext, useContext } from 'react';

/** Why there is no session: never signed in (or restore failed), the session ended, or the user signed out. */
export type AnonymousReason = 'initial' | 'expired' | 'signedOut';

export type SessionState =
  | { status: 'loading' }
  | { status: 'anonymous'; reason: AnonymousReason }
  | { status: 'authenticated'; me: Me };

export type SessionValue = SessionState & {
  /** User whose session last expired in this tab, or null; cleared by an explicit sign-out. */
  expiredUserId: string | null;
  signIn: (tokens: TokenResponse) => Promise<void>;
  signOut: () => Promise<void>;
  /** Reloads the profile of the signed-in user; a no-op when anonymous. */
  refreshMe: () => Promise<void>;
  /** Replaces the signed-in profile with a fresh server copy, e.g. a PATCH response; returns false and does nothing when the signed-in identity differs. */
  applyMe: (me: Me) => boolean;
};

export const SessionContext = createContext<SessionValue | null>(null);

/** Current session plus `signIn`/`signOut`; must be used below `SessionProvider`. */
export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error('useSession must be used within SessionProvider');
  return value;
}
