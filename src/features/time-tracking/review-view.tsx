import type { TimeEntryList } from '@kvnann/gastroflow-contracts';
import { useTranslation } from 'react-i18next';
import { EntryTable } from './entry-table';
import { NoShowList } from './no-show-list';

/** Flagged entries newest first, then the no-shows: the manager's review queue. */
export function ReviewList({
  businessId,
  storeId,
  timeZone,
  data,
}: {
  businessId: string;
  storeId: string;
  timeZone: string;
  data: TimeEntryList;
}) {
  const { t } = useTranslation('app');
  const entries = [...data.entries].sort((a, b) => b.startAt.localeCompare(a.startAt));
  return (
    <div className="grid gap-4">
      {entries.length === 0 && data.noShows.length === 0 && (
        <p className="text-muted-foreground">{t('timeTracking.flagsEmpty')}</p>
      )}
      {entries.length > 0 && (
        <EntryTable
          businessId={businessId}
          storeId={storeId}
          timeZone={timeZone}
          entries={entries}
          showDate
        />
      )}
      <NoShowList noShows={[...data.noShows].sort((a, b) => b.date.localeCompare(a.date))} />
    </div>
  );
}
