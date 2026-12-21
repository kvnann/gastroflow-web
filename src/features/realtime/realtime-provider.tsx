import {
  realtimeEvents,
  type LiveBoard,
  type PlanView,
  type ScheduleRun,
  type ScheduleRunUpdatedEvent,
  type ShiftsChangedEvent,
  type TimeStatusEvent,
} from '@kvnann/gastroflow-contracts';
import { resolveLocale } from '@kvnann/gastroflow-i18n';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { toast } from 'sonner';
import { notificationText } from '@/features/notifications/notification-text';
import { useSession } from '@/features/session/use-session';
import { getConfig } from '@/config';
import { i18n } from '@/lib/i18n';
import { createRealtime, type Realtime, type StoreRef } from '@/lib/realtime';
import { isFinished } from '@/features/schedule-runs/run-lock';
import { invalidateShiftQueries } from '@/features/shifts/shift-sync';
import { patchLiveBoard } from '@/features/time-tracking/live-board-patch';
import { liveBoardKey } from '@/features/time-tracking/use-time-tracking-queries';
import { freshAccessToken } from './fresh-access-token';
import { RealtimeContext, type RealtimeHandle } from './realtime-context';

const noop = (): void => undefined;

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
  invalidateShiftQueries(queryClient, businessId, storeId, (queryKey) => touches(queryKey[3]));
  void queryClient.invalidateQueries({ queryKey: [businessId, storeId, 'shift-claims'] });
  void queryClient.invalidateQueries({ queryKey: [businessId, storeId, 'publish-preview'] });
}

/**
 * Applies a generation's progress to the run and to the plan views that carry it as `activeRun`;
 * when it ends, the plan, the run list and the notification count are refetched.
 */
function applyRunUpdate(queryClient: QueryClient, event: ScheduleRunUpdatedEvent): void {
  const { businessId, storeId, run } = event;
  const finished = isFinished(run.status);
  queryClient.setQueryData<ScheduleRun>([businessId, storeId, 'schedule-runs', run.id], (old) =>
    old ? { ...old, status: run.status, progress: run.progress, errorCode: run.errorCode } : old,
  );
  queryClient.setQueriesData<PlanView>({ queryKey: [businessId, storeId, 'shifts'] }, (view) =>
    view
      ? {
          ...view,
          activeRun: finished
            ? null
            : {
                id: run.id,
                status: run.status,
                progress: run.progress,
                from: run.from,
                to: run.to,
              },
        }
      : view,
  );
  if (!finished) return;
  // The run itself is read again so its summary arrives; the plan holds the generated drafts.
  void queryClient.invalidateQueries({ queryKey: [businessId, storeId, 'schedule-runs'] });
  void queryClient.invalidateQueries({ queryKey: [businessId, storeId, 'shifts'] });
  void queryClient.invalidateQueries({ queryKey: [businessId, storeId, 'open-shifts'] });
  void queryClient.invalidateQueries({ queryKey: [businessId, 'notifications', 'unread-count'] });
}

/** Moves the members of a `time.status` event on the cached live board; entries are refetched. */
function applyTimeStatus(queryClient: QueryClient, event: TimeStatusEvent): void {
  const { businessId, storeId } = event;
  const key = liveBoardKey(businessId, storeId);
  const cached = queryClient.getQueryData<LiveBoard>(key);
  if (cached) {
    const { board, refetch } = patchLiveBoard(cached, event);
    queryClient.setQueryData(key, board);
    if (refetch) void queryClient.invalidateQueries({ queryKey: key });
  }
  void queryClient.invalidateQueries({ queryKey: [businessId, storeId, 'time-entries'] });
}

/** Events may have been missed while disconnected, so everything they touch is refetched. */
function invalidateAfterReconnect(queryClient: QueryClient, store: StoreRef | null): void {
  if (!store) return;
  const { businessId, storeId } = store;
  invalidateShiftQueries(queryClient, businessId, storeId);
  for (const kind of ['shift-claims', 'publish-preview', 'schedule-runs', 'time-entries']) {
    void queryClient.invalidateQueries({ queryKey: [businessId, storeId, kind] });
  }
  void queryClient.invalidateQueries({ queryKey: liveBoardKey(businessId, storeId) });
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
    const live = createRealtime({
      url: getConfig().apiUrl,
      getToken: ({ force }) => freshAccessToken(force),
    });
    const offShifts = live.on(realtimeEvents.shiftsChanged, (event) => {
      invalidateShifts(queryClient, event);
    });
    const offRun = live.on(realtimeEvents.scheduleRunUpdated, (event) => {
      applyRunUpdate(queryClient, event);
    });
    const offTimeStatus = live.on(realtimeEvents.timeStatus, (event) => {
      applyTimeStatus(queryClient, event);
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
      offRun();
      offTimeStatus();
      offNotification();
      offReconnect();
      leaveStore.current = noop;
      connection.current = null;
      live.close();
    };
  }, [userId, queryClient]);

  return <RealtimeContext value={handle}>{children}</RealtimeContext>;
}
