import type { TimeEntry } from '@kvnann/gastroflow-contracts';
import { monthRange, todayIn } from '@kvnann/gastroflow-domain';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { storeQuery } from '@/features/stores/use-store-queries';
import { formatDuration } from './format';
import { MonthNav } from './month-nav';
import { monthTotals } from './month-totals';
import { useTimeEntries } from './use-time-tracking-queries';

/** Members with entries in a month and what they worked. */
export function WorkersOverview({
  businessId,
  storeId,
  month,
  onMonthChange,
}: {
  businessId: string;
  storeId: string;
  month: string | undefined;
  onMonthChange: (month: string) => void;
}) {
  const { t } = useTranslation(['timeTracking', 'app', 'common']);
  const { data: store } = useQuery(storeQuery(businessId, storeId));
  const shown = month ?? (store ? todayIn(store.timezone).slice(0, 7) : '');
  const range = shown ? monthRange(shown) : { from: '', to: '' };
  const list = useTimeEntries(businessId, storeId, range);
  if (!store || shown === '') return <p className="text-muted-foreground">{t('common:loading')}</p>;

  const byMember = new Map<string, TimeEntry[]>();
  for (const entry of list.data?.entries ?? []) {
    byMember.set(entry.memberId, [...(byMember.get(entry.memberId) ?? []), entry]);
  }
  const rows = [...byMember.entries()]
    .map(([memberId, entries]) => ({ memberId, entries, name: entries[0]?.member }))
    .sort((a, b) => (a.name?.lastName ?? '').localeCompare(b.name?.lastName ?? ''));
  return (
    <div className="grid gap-4">
      <MonthNav month={shown} onChange={onMonthChange} />
      {list.isError && <p role="alert">{t('app:timeTracking.loadError')}</p>}
      {list.data && rows.length === 0 && (
        <p className="text-muted-foreground">{t('app:timeTracking.monthEmpty')}</p>
      )}
      {rows.length > 0 && (
        <table className="w-full text-left text-sm">
          <thead className="text-muted-foreground">
            <tr>
              <th className="p-2 font-medium">{t('app:timeTracking.member')}</th>
              <th className="p-2 font-medium">{t('timeTracking:entry.worked')}</th>
              <th className="p-2 font-medium">{t('timeTracking:entry.planned')}</th>
              <th className="p-2 font-medium">{t('timeTracking:unplanned.pending')}</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map(({ memberId, entries, name }) => {
              const totals = monthTotals(entries);
              return (
                <tr key={memberId}>
                  <td className="p-2 font-medium">
                    <Link
                      to="/b/$businessId/s/$storeId/time-tracking/workers/$memberId"
                      params={{ businessId, storeId, memberId }}
                      search={{ month: shown }}
                      className="underline"
                    >
                      {name?.firstName} {name?.lastName}
                    </Link>
                  </td>
                  <td className="p-2">{formatDuration(totals.workedMinutes)}</td>
                  <td className="p-2">{formatDuration(totals.plannedOverlapMinutes)}</td>
                  <td className="p-2">{formatDuration(totals.pendingMinutes)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}
