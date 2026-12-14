import { realtimeEvents, type ShiftsChangedEvent } from '@kvnann/gastroflow-contracts';
import { resolveLocale } from '@kvnann/gastroflow-i18n';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { toast } from 'sonner';
import { notificationText } from '@/features/notifications/notification-text';
import { useSession } from '@/features/session/use-session';
import { getConfig } from '@/config';
import { isExpiring } from '@/lib/access-token-expiry';
import { api, tokenStore } from '@/lib/api';
import { i18n } from '@/lib/i18n';
import { createRealtime, type Realtime, type StoreRef } from '@/lib/realtime';
import { RealtimeContext, type RealtimeHandle } from './realtime-context';

const noop = (): void => undefined;

/**
 * A token valid for a handshake: the current one, or a refreshed one when it is (nearly)
 * expired. Without a token nothing is refreshed: the session has ended, and the still-valid
 * refresh cookie must not bring it back.
 */
async function freshAccessToken(): Promise<string | null> {
  const token = tokenStore.getAccessToken();
  if (token === null || !isExpiring(token)) return token;
  try {
    if (!(await api.refreshSession())) return null;
  } catch {
    return null;
  }
  return tokenStore.getAccessToken();
}

interface DatedKey {
  from: string;
  to: string;
}

function isRange(value: unknown): value is DatedKey {
  return (
    typeof value === 'object' &&
    value !== null &&
    'from' in value &&
    'to' in value &&
    typeof value.from === 'string' &&
    typeof value.to === 'string'
  );
}

/** Refetches only the plan and open-shift queries whose range holds a changed date. */
function invalidateShifts(queryClient: QueryClient, event: ShiftsChangedEvent): void {
  const { businessId, storeId, dates } = event;
  const touches = (range: unknown): boolean =>
    // An unknown key shape is refetched rather than risking a stale grid.
    !isRange(range) || dates.some((date) => date >= range.from && date <= range.to);
  for (const kind of ['shifts', 'open-shifts']) {
    void queryClient.invalidateQueries({
      queryKey: [businessId, storeId, kind],
      predicate: (query) => touches(query.queryKey[3]),
    });
  }
  void queryClient.invalidateQueries({ queryKey: [businessId, storeId, 'shift-claims'] });
  void queryClient.invalidateQueries({ queryKey: [businessId, storeId, 'publish-preview'] });
}

/** Events may have been missed while disconnected, so everything they touch is refetched. */
function invalidateAfterReconnect(queryClient: QueryClient, store: StoreRef | null): void {
  if (!store) return;
  const { businessId, storeId } = store;
  for (const kind of ['shifts', 'open-shifts', 'shift-claims', 'publish-preview']) {
    void queryClient.invalidateQueries({ queryKey: [businessId, storeId, kind] });
  }
  void queryClient.invalidateQueries({ queryKey: [businessId, 'notifications'] });
}

/**
 * Holds one Socket.IO connection for the signed-in user, closes it on sign-out and when the
 * user changes, and turns server events into query invalidations and toasts.
 */
export function RealtimeProvider({ children }: { children: ReactNode }) {
  const session = useSession();
  const queryClient = useQueryClient();
  const userId = session.status === 'authenticated' ? session.me.id : null;
  // Children subscribe before the connection exists (their effects run first), so the wish is
  // kept here and applied whenever a connection starts.
  const connection = useRef<Realtime | null>(null);
  const wanted = useRef<StoreRef | null>(null);
  const leaveStore = useRef<() => void>(noop);

  const handle = useMemo<RealtimeHandle>(
    () => ({
      subscribeStore(store) {
        const mine = { ...store };
        leaveStore.current();
        wanted.current = mine;
        leaveStore.current = connection.current?.subscribeStore(mine) ?? noop;
        return () => {
          if (wanted.current !== mine) return;
          wanted.current = null;
          leaveStore.current();
          leaveStore.current = noop;
        };
      },
    }),
    [],
  );

  useEffect(() => {
    if (userId === null) return;
    const live = createRealtime({ url: getConfig().apiUrl, getToken: freshAccessToken });
    const offShifts = live.on(realtimeEvents.shiftsChanged, (event) => {
      invalidateShifts(queryClient, event);
    });
    const offNotification = live.on(realtimeEvents.notificationCreated, (event) => {
      void queryClient.invalidateQueries({ queryKey: [event.businessId, 'notifications'] });
      const { title } = notificationText(
        i18n.t,
        event.notification,
        resolveLocale(i18n.language),
        // Dates in the texts are calendar days, so the zone cannot change what is shown.
        'UTC',
      );
      toast(title);
    });
    const offReconnect = live.onReconnect(() => {
      invalidateAfterReconnect(queryClient, wanted.current);
    });
    connection.current = live;
    if (wanted.current) leaveStore.current = live.subscribeStore(wanted.current);
    return () => {
      offShifts();
      offNotification();
      offReconnect();
      leaveStore.current = noop;
      connection.current = null;
      live.close();
    };
  }, [userId, queryClient]);

  return <RealtimeContext value={handle}>{children}</RealtimeContext>;
}
