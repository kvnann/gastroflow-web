import { monthRange, todayIn } from '@kvnann/gastroflow-domain';
import { resolveLocale } from '@kvnann/gastroflow-i18n';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { formatShortDate } from '@/features/shifts/plan-format';
import { storeQuery } from '@/features/stores/use-store-queries';
import { EntryTable } from './entry-table';
import { formatDuration } from './format';
import { MonthNav } from './month-nav';
import { monthTotals } from './month-totals';
import { useTimeEntries } from './use-time-tracking-queries';

/** One member's month: entries, the worked minutes of every day and the month totals. */
export function WorkerMonth({
  businessId,
  storeId,
  memberId,
  month,
  onMonthChange,
}: {
  businessId: string;
  storeId: string;
  memberId: string;
  month: string | undefined;
  onMonthChange: (month: string) => void;
}) {
  const { t, i18n } = useTranslation(['timeTracking', 'app', 'common']);
  const locale = resolveLocale(i18n.language);
  const { data: store } = useQuery(storeQuery(businessId, storeId));
  const shown = month ?? (store ? todayIn(store.timezone).slice(0, 7) : '');
  const range = shown ? monthRange(shown) : { from: '', to: '' };
  const list = useTimeEntries(businessId, storeId, { ...range, memberId });
  if (!store || shown === '') return <p className="text-muted-foreground">{t('common:loading')}</p>;
  const entries = list.data?.entries ?? [];
  const totals = monthTotals(entries);
  const first = entries[0]?.member;
  const figures: [string, number][] = [
    [t('timeTracking:entry.worked'), totals.workedMinutes],
    [t('timeTracking:entry.planned'), totals.plannedOverlapMinutes],
    [t('app:timeTracking.unplannedApproved'), totals.approvedMinutes],
    [t('app:timeTracking.unplannedPending'), totals.pendingMinutes],
    [t('app:timeTracking.unplannedRejected'), totals.rejectedMinutes],
  ];
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <Link
            to="/b/$businessId/s/$storeId/time-tracking/workers"
            params={{ businessId, storeId }}
            search={{ month: shown }}
            className="underline"
          >
            {t('common:back')}
          </Link>
          {first && (
            <h2 className="font-medium">
              {first.firstName} {first.lastName}
            </h2>
          )}
        </div>
        <MonthNav month={shown} onChange={onMonthChange} />
      </div>
      {list.isError && <p role="alert">{t('app:timeTracking.loadError')}</p>}
      <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-5">
        {figures.map(([label, minutes]) => (
          <div key={label} className="rounded-md border p-2">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="font-medium">{formatDuration(minutes)}</dd>
          </div>
        ))}
      </dl>
      {list.data && entries.length === 0 && (
        <p className="text-muted-foreground">{t('app:timeTracking.monthEmpty')}</p>
      )}
      {entries.length > 0 && (
        <>
          <ul className="flex flex-wrap gap-2 text-sm" aria-label={t('app:timeTracking.dayTotals')}>
            {[...totals.days.entries()]
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([day, minutes]) => (
                <li key={day} className="rounded-md bg-muted px-2 py-1">
                  {formatShortDate(day, locale)}: {formatDuration(minutes)}
                </li>
              ))}
          </ul>
          <EntryTable
            businessId={businessId}
            storeId={storeId}
            timeZone={store.timezone}
            entries={entries}
            showMember={false}
            showDate
          />
        </>
      )}
    </div>
  );
}
