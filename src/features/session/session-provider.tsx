import { endpoints, type Me, type TokenResponse } from '@kvnann/gastroflow-contracts';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { clearPendingInvite } from '@/features/invitations/pending-invite';
import { api, bindTokenUser, tokenStore } from '@/lib/api';
import { i18n } from '@/lib/i18n';
import { logoutSettled, trackLogout } from '@/lib/pending-logout';
import { openSessionBroadcast, type SessionBroadcast } from '@/lib/session-broadcast';
import { sessionEvents } from '@/lib/session-events';
import { SessionContext, type SessionState, type SessionValue } from './use-session';

/**
 * Restores the session from the refresh cookie on mount, keeps it in step with the other tabs
 * of this origin and exposes it through `useSession`.
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<SessionState>({ status: 'loading' });
  // Bumped on every state transition so a continuation started earlier cannot overwrite it.
  const epoch = useRef(0);
  // Mirrors `state` so callbacks can judge the identity synchronously.
  const latest = useRef<SessionState>(state);
  const broadcast = useRef<SessionBroadcast | null>(null);
  const lastUserId = useRef<string | null>(null);
  // Who the last expired session belonged to, so a different user signing in afterwards does
  // not land on the previous user's page.
  const [expiredUserId, setExpiredUserId] = useState<string | null>(null);

  const commit = useCallback((next: SessionState): void => {
    if (next.status === 'authenticated') {
      // Toasts describe what the previous identity did; the next one must not see them.
      if (lastUserId.current !== null && lastUserId.current !== next.me.id) toast.dismiss();
      lastUserId.current = next.me.id;
    }
    latest.current = next;
    bindTokenUser(next.status === 'authenticated' ? next.me.id : null);
    setState(next);
  }, []);

  // refreshSession is single-flight, so a StrictMode remount joins the request in flight.
  const restore = useCallback(
    async (mine: number): Promise<void> => {
      let next: SessionState = { status: 'anonymous', reason: 'initial' };
      try {
        if (await api.refreshSession()) {
          try {
            next = { status: 'authenticated', me: await api.call(endpoints.me.get) };
          } catch (error) {
            if (epoch.current === mine) await tokenStore.clear();
            throw error;
          }
        }
      } catch {
        // Network or server failure: the session cannot be shown, so the user sees the sign-in.
      }
      if (epoch.current !== mine) {
        // A sign-out that overtook this restore has already cleared the store, but the refresh
        // that was still in flight stored its token afterwards.
        if (latest.current.status === 'anonymous') await tokenStore.clear();
        return;
      }
      // The language follows only a result that is still current.
      if (next.status === 'authenticated') await i18n.changeLanguage(next.me.locale);
      if (epoch.current === mine) commit(next);
    },
    [commit],
  );

  // Another identity now owns the refresh cookie: nothing of the previous one may stay visible.
  const reidentify = useCallback(async (): Promise<void> => {
    epoch.current += 1;
    const mine = epoch.current;
    commit({ status: 'loading' });
    queryClient.clear();
    toast.dismiss();
    await tokenStore.clear();
    await restore(mine);
  }, [commit, queryClient, restore]);

  useEffect(() => {
    void restore(epoch.current);
    const offExpired = sessionEvents.on('expired', () => {
      const current = latest.current;
      if (current.status === 'authenticated') setExpiredUserId(current.me.id);
      epoch.current += 1;
      commit({ status: 'anonymous', reason: 'expired' });
      queryClient.clear();
    });
    const offIdentity = sessionEvents.on('identityChanged', () => {
      void reidentify();
    });
    const channel = openSessionBroadcast((message) => {
      if (message.type === 'signedOut') {
        // The other tab already ended the server session; this one only forgets it.
        epoch.current += 1;
        commit({ status: 'anonymous', reason: 'signedOut' });
        setExpiredUserId(null);
        queryClient.clear();
        void tokenStore.clear();
        return;
      }
      const current = latest.current;
      if (current.status === 'authenticated' && current.me.id === message.userId) return;
      void reidentify();
    });
    broadcast.current = channel;
    return () => {
      // A StrictMode remount restores again; the first mount's result must not apply.
      epoch.current += 1;
      offExpired();
      offIdentity();
      channel.close();
      broadcast.current = null;
      bindTokenUser(null);
    };
  }, [commit, queryClient, reidentify, restore]);

  const signIn = useCallback(
    async (tokens: TokenResponse): Promise<void> => {
      // A logout response still on its way would clear the refresh cookie these tokens came with.
      await logoutSettled();
      epoch.current += 1;
      const mine = epoch.current;
      // Data cached for the previous identity must not be visible to the new one.
      queryClient.clear();
      bindTokenUser(null);
      await tokenStore.setTokens({ accessToken: tokens.accessToken });
      let me: Me;
      try {
        me = await api.call(endpoints.me.get);
      } catch (error) {
        if (epoch.current === mine) await tokenStore.clear();
        throw error;
      }
      if (epoch.current !== mine) return;
      await i18n.changeLanguage(me.locale);
      if (epoch.current !== mine) return;
      commit({ status: 'authenticated', me });
      broadcast.current?.post({ type: 'signedIn', userId: me.id });
    },
    [commit, queryClient],
  );

  const signOut = useCallback(async (): Promise<void> => {
    epoch.current += 1;
    const mine = epoch.current;
    // The next person on this device must not be sent to an invitation meant for someone else.
    clearPendingInvite();
    // Anonymous first, so a profile response landing during the logout request cannot apply.
    commit({ status: 'anonymous', reason: 'signedOut' });
    setExpiredUserId(null);
    queryClient.clear();
    const request = api.call(endpoints.auth.logout, { body: {} }).then(() => undefined);
    trackLogout(request);
    try {
      await request;
    } catch {
      // The local session ends even when the server cannot be reached.
    }
    // A sign-in that started meanwhile owns the token store and the other tabs' session now.
    if (epoch.current !== mine) return;
    // Told only now: a sign-in in another tab must not race this response's cookie deletion.
    broadcast.current?.post({ type: 'signedOut' });
    await tokenStore.clear();
  }, [commit, queryClient]);

  const refreshMe = useCallback(async (): Promise<void> => {
    const mine = epoch.current;
    try {
      const me = await api.call(endpoints.me.get);
      const current = latest.current;
      if (epoch.current === mine && current.status === 'authenticated' && current.me.id === me.id) {
        commit({ status: 'authenticated', me });
      }
    } catch {
      // The stale profile stays; the next successful request refreshes it.
    }
  }, [commit]);

  const applyMe = useCallback(
    (me: Me): boolean => {
      const current = latest.current;
      if (current.status !== 'authenticated' || current.me.id !== me.id) return false;
      // Newer than any profile request still in flight, so those must not overwrite it.
      epoch.current += 1;
      commit({ status: 'authenticated', me });
      return true;
    },
    [commit],
  );

  const value = useMemo<SessionValue>(
    () => ({ ...state, expiredUserId, signIn, signOut, refreshMe, applyMe }),
    [state, expiredUserId, signIn, signOut, refreshMe, applyMe],
  );

  return <SessionContext value={value}>{children}</SessionContext>;
}
