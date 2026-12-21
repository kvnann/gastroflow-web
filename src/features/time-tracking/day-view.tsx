import { addDays, todayIn } from '@kvnann/gastroflow-domain';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAccess } from '@/features/access/use-access';
import { storeQuery } from '@/features/stores/use-store-queries';
import { CorrectionDialog } from './correction-dialog';
import { EntryTable } from './entry-table';
import { NoShowList } from './no-show-list';
import { RejectedSubmissions } from './rejected-submissions';
import { useTimeEntries } from './use-time-tracking-queries';

/** One day of entries with its no-shows and refused kiosk submissions. */
export function DayView({
  businessId,
  storeId,
  date,
  onDateChange,
}: {
  businessId: string;
  storeId: string;
  date: string | undefined;
  onDateChange: (date: string) => void;
}) {
  const { t } = useTranslation(['timeTracking', 'app', 'common']);
  const access = useAccess();
  const { data: store } = useQuery(storeQuery(businessId, storeId));
  const day = date ?? (store ? todayIn(store.timezone) : '');
  const list = useTimeEntries(businessId, storeId, { from: day, to: day });
  const [adding, setAdding] = useState(false);
  if (!store || day === '') return <p className="text-muted-foreground">{t('common:loading')}</p>;
  const data = list.data;
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label={t('app:timeTracking.previousDay')}
          onClick={() => {
            onDateChange(addDays(day, -1));
          }}
        >
          <ChevronLeft aria-hidden />
        </Button>
        <Input
          type="date"
          className="w-auto"
          aria-label={t('timeTracking:entry.workDate')}
          value={day}
          onChange={(event) => {
            if (event.target.value) onDateChange(event.target.value);
          }}
        />
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label={t('app:timeTracking.nextDay')}
          onClick={() => {
            onDateChange(addDays(day, 1));
          }}
        >
          <ChevronRight aria-hidden />
        </Button>
        {access.ready && access.can('time_tracking', 'edit') && (
          <Button
            type="button"
            onClick={() => {
              setAdding(true);
            }}
          >
            <Plus aria-hidden />
            {t('app:timeTracking.addTime')}
          </Button>
        )}
      </div>
      {list.isError && <p role="alert">{t('app:timeTracking.loadError')}</p>}
      {data && (
        <>
          {data.entries.length === 0 ? (
            <p className="text-muted-foreground">{t('app:timeTracking.dayEmpty')}</p>
          ) : (
            <EntryTable
              businessId={businessId}
              storeId={storeId}
              timeZone={store.timezone}
              entries={data.entries}
            />
          )}
          {data.ignoredEventCount > 0 && (
            <p className="text-sm text-muted-foreground">
              {t('timeTracking:entry.ignoredEvents', { count: data.ignoredEventCount })}
            </p>
          )}
          <NoShowList noShows={data.noShows} />
          <RejectedSubmissions rejected={data.rejected} timeZone={store.timezone} />
        </>
      )}
      {adding && (
        <CorrectionDialog
          businessId={businessId}
          storeId={storeId}
          timeZone={store.timezone}
          mode="add"
          date={day}
          onClose={() => {
            setAdding(false);
          }}
        />
      )}
    </div>
  );
}
