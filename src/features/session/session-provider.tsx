import { endpoints, type Me, type TokenResponse } from '@kvnann/gastroflow-contracts';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { api, tokenStore } from '@/lib/api';
import { i18n } from '@/lib/i18n';
import { logoutSettled, trackLogout } from '@/lib/pending-logout';
import { sessionEvents } from '@/lib/session-events';
import { SessionContext, type SessionState, type SessionValue } from './use-session';

/** Restores the session from the refresh cookie on mount and exposes it through `useSession`. */
export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<SessionState>({ status: 'loading' });
  // Bumped on every state transition so a continuation started earlier cannot overwrite it.
  const epoch = useRef(0);
  // Mirrors `state` so callbacks can judge the identity synchronously.
  const latest = useRef<SessionState>(state);
  useEffect(() => {
    latest.current = state;
  }, [state]);

  useEffect(() => {
    let cancelled = false;
    const started = epoch.current;
    // refreshSession is single-flight, so a StrictMode remount joins the request in flight.
    const restore = async (): Promise<SessionState> => {
      try {
        if (!(await api.refreshSession())) return { status: 'anonymous', reason: 'initial' };
        try {
          const me = await api.call(endpoints.me.get);
          await i18n.changeLanguage(me.locale);
          return { status: 'authenticated', me };
        } catch (error) {
          await tokenStore.clear();
          throw error;
        }
      } catch {
        // Network or server failure: the session cannot be shown, so the user sees the sign-in.
        return { status: 'anonymous', reason: 'initial' };
      }
    };
    void restore().then((next) => {
      if (!cancelled && epoch.current === started) setState(next);
    });
    const unsubscribe = sessionEvents.on('expired', () => {
      epoch.current += 1;
      setState({ status: 'anonymous', reason: 'expired' });
      queryClient.clear();
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [queryClient]);

  const signIn = useCallback(
    async (tokens: TokenResponse): Promise<void> => {
      // A logout response still on its way would clear the refresh cookie these tokens came with.
      await logoutSettled();
      epoch.current += 1;
      const mine = epoch.current;
      // Data cached for the previous identity must not be visible to the new one.
      queryClient.clear();
      await tokenStore.setTokens({ accessToken: tokens.accessToken });
      try {
        const me = await api.call(endpoints.me.get);
        await i18n.changeLanguage(me.locale);
        if (epoch.current === mine) setState({ status: 'authenticated', me });
      } catch (error) {
        if (epoch.current === mine) await tokenStore.clear();
        throw error;
      }
    },
    [queryClient],
  );

  const signOut = useCallback(async (): Promise<void> => {
    epoch.current += 1;
    const mine = epoch.current;
    // Anonymous first, so a profile response landing during the logout request cannot apply.
    latest.current = { status: 'anonymous', reason: 'signedOut' };
    setState(latest.current);
    queryClient.clear();
    const request = api.call(endpoints.auth.logout, { body: {} }).then(() => undefined);
    trackLogout(request);
    try {
      await request;
    } catch {
      // The local session ends even when the server cannot be reached.
    }
    // A sign-in that started meanwhile owns the token store now.
    if (epoch.current === mine) await tokenStore.clear();
  }, [queryClient]);

  const refreshMe = useCallback(async (): Promise<void> => {
    const mine = epoch.current;
    try {
      const me = await api.call(endpoints.me.get);
      if (epoch.current === mine) {
        setState((current) =>
          current.status === 'authenticated' ? { status: 'authenticated', me } : current,
        );
      }
    } catch {
      // The stale profile stays; the next successful request refreshes it.
    }
  }, []);

  const applyMe = useCallback((me: Me): boolean => {
    const current = latest.current;
    if (current.status !== 'authenticated' || current.me.id !== me.id) return false;
    // Newer than any profile request still in flight, so those must not overwrite it.
    epoch.current += 1;
    latest.current = { status: 'authenticated', me };
    setState(latest.current);
    return true;
  }, []);

  const value = useMemo<SessionValue>(
    () => ({ ...state, signIn, signOut, refreshMe, applyMe }),
    [state, signIn, signOut, refreshMe, applyMe],
  );

  return <SessionContext value={value}>{children}</SessionContext>;
}
