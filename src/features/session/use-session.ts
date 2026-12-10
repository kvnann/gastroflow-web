import type { Me, TokenResponse } from '@kvnann/gastroflow-contracts';
import { createContext, useContext } from 'react';

export type SessionState =
  { status: 'loading' } | { status: 'anonymous' } | { status: 'authenticated'; me: Me };

export type SessionValue = SessionState & {
  signIn: (tokens: TokenResponse) => Promise<void>;
  signOut: () => Promise<void>;
  /** Reloads the profile of the signed-in user; a no-op when anonymous. */
  refreshMe: () => Promise<void>;
};

export const SessionContext = createContext<SessionValue | null>(null);

/** Current session plus `signIn`/`signOut`; must be used below `SessionProvider`. */
export function useSession(): SessionValue {
  const value = useContext(SessionContext);
  if (!value) throw new Error('useSession must be used within SessionProvider');
  return value;
}
