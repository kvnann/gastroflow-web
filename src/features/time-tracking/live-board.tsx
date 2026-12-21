import type { LiveBoard as LiveBoardData } from '@kvnann/gastroflow-contracts';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { storeQuery } from '@/features/stores/use-store-queries';
import { formatShiftTimes } from '@/lib/time-format';
import { formatClock } from './format';
import { useLiveBoard } from './use-time-tracking-queries';

type Status = LiveBoardData['members'][number]['status'];

const order: Status[] = ['working', 'paused', 'not_arrived', 'missing_clock_out', 'out', 'done'];

/** Everyone with a shift or an entry today, grouped by where they are against the plan. */
export function LiveBoard({ businessId, storeId }: { businessId: string; storeId: string }) {
  const { t } = useTranslation(['timeTracking', 'app', 'common']);
  const { data: store } = useQuery(storeQuery(businessId, storeId));
  const { data, isError } = useLiveBoard(businessId, storeId);
  if (isError && !data) return <p role="alert">{t('app:timeTracking.loadError')}</p>;
  if (!data || !store) return <p className="text-muted-foreground">{t('common:loading')}</p>;
  if (data.members.length === 0)
    return <p className="text-muted-foreground">{t('app:timeTracking.liveEmpty')}</p>;
  return (
    <div className="grid gap-4">
      {order.map((status) => {
        const rows = data.members.filter((member) => member.status === status);
        if (rows.length === 0) return null;
        return (
          <section key={status} aria-labelledby={`live-${status}`} className="grid gap-1">
            <h2 id={`live-${status}`} className="text-sm font-medium">
              {t(`timeTracking:liveStatus.${status}`)} ({rows.length})
            </h2>
            <ul className="divide-y rounded-md border text-sm">
              {rows.map((member) => (
                <li
                  key={member.memberId}
                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
                >
                  <span className="font-medium">
                    {member.firstName} {member.lastName}
                  </span>
                  <span className="text-muted-foreground">
                    {member.shifts.map((shift) => formatShiftTimes(shift)).join(', ')}
                    {member.since && (
                      <>
                        {member.shifts.length > 0 && ' · '}
                        {t('app:timeTracking.since', {
                          time: formatClock(member.since, store.timezone),
                        })}
                      </>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
