import { daysBetween, monthRange, todayIn } from '@kvnann/gastroflow-domain';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Input } from '@/components/ui/input';
import { storeQuery } from '@/features/stores/use-store-queries';
import { ReviewList } from './review-view';
import { useTimeEntries } from './use-time-tracking-queries';

const maxDays = 31;

/** Flagged entries and no-shows of a range (default: the current month), the review queue. */
export function FlagsView({
  businessId,
  storeId,
  from,
  to,
  onRangeChange,
}: {
  businessId: string;
  storeId: string;
  from: string | undefined;
  to: string | undefined;
  onRangeChange: (range: { from: string; to: string }) => void;
}) {
  const { t } = useTranslation(['timeTracking', 'app', 'common']);
  const { data: store } = useQuery(storeQuery(businessId, storeId));
  const fallback = store ? monthRange(todayIn(store.timezone).slice(0, 7)) : null;
  const range = { from: from ?? fallback?.from ?? '', to: to ?? fallback?.to ?? '' };
  const valid =
    range.from !== '' && range.to >= range.from && daysBetween(range.from, range.to) < maxDays;
  const list = useTimeEntries(
    businessId,
    storeId,
    valid ? { ...range, flagged: true } : { from: '', to: '' },
    valid,
  );
  if (!store) return <p className="text-muted-foreground">{t('common:loading')}</p>;
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Input
          type="date"
          className="w-auto"
          aria-label={t('app:timeTracking.from')}
          value={range.from}
          onChange={(event) => {
            if (event.target.value) onRangeChange({ ...range, from: event.target.value });
          }}
        />
        <Input
          type="date"
          className="w-auto"
          aria-label={t('app:timeTracking.to')}
          value={range.to}
          onChange={(event) => {
            if (event.target.value) onRangeChange({ ...range, to: event.target.value });
          }}
        />
      </div>
      {!valid && <p role="alert">{t('app:timeTracking.rangeInvalid')}</p>}
      {list.isError && <p role="alert">{t('app:timeTracking.loadError')}</p>}
      {list.data && (
        <ReviewList
          businessId={businessId}
          storeId={storeId}
          timeZone={store.timezone}
          data={list.data}
        />
      )}
    </div>
  );
}
