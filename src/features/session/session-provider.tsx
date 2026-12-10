import { endpoints, type TokenResponse } from '@kvnann/gastroflow-contracts';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, tokenStore } from '@/lib/api';
import { i18n } from '@/lib/i18n';
import { sessionEvents } from '@/lib/session-events';
import { SessionContext, type SessionState, type SessionValue } from './use-session';

/** Restores the session from the refresh cookie on mount and exposes it through `useSession`. */
export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<SessionState>({ status: 'loading' });

  useEffect(() => {
    let cancelled = false;
    // refreshSession is single-flight, so a StrictMode remount joins the request in flight.
    const restore = async (): Promise<SessionState> => {
      try {
        if (!(await api.refreshSession())) return { status: 'anonymous' };
        const me = await api.call(endpoints.me.get);
        await i18n.changeLanguage(me.locale);
        return { status: 'authenticated', me };
      } catch {
        // Network or server failure: the session cannot be shown, so the user sees the sign-in.
        return { status: 'anonymous' };
      }
    };
    void restore().then((next) => {
      if (!cancelled) setState(next);
    });
    const unsubscribe = sessionEvents.on('expired', () => {
      setState({ status: 'anonymous' });
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  const signIn = useCallback(async (tokens: TokenResponse): Promise<void> => {
    await tokenStore.setTokens({ accessToken: tokens.accessToken });
    try {
      const me = await api.call(endpoints.me.get);
      await i18n.changeLanguage(me.locale);
      setState({ status: 'authenticated', me });
    } catch (error) {
      await tokenStore.clear();
      throw error;
    }
  }, []);

  const signOut = useCallback(async (): Promise<void> => {
    try {
      await api.call(endpoints.auth.logout, { body: {} });
    } catch {
      // The local session ends even when the server cannot be reached.
    }
    await tokenStore.clear();
    queryClient.clear();
    setState({ status: 'anonymous' });
  }, [queryClient]);

  const value = useMemo<SessionValue>(
    () => ({ ...state, signIn, signOut }),
    [state, signIn, signOut],
  );

  return <SessionContext value={value}>{children}</SessionContext>;
}
