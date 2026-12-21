import type { TimeCorrection } from '@kvnann/gastroflow-contracts';
import { resolveLocale } from '@kvnann/gastroflow-i18n';
import { useTranslation } from 'react-i18next';
import { formatClock, formatDateTime } from './format';
import { useTimeCorrections } from './use-time-tracking-queries';

type Stored = TimeCorrection['before'];

function times(stored: Stored, timeZone: string): string {
  return stored
    ? `${formatClock(stored.startAt, timeZone)}–${formatClock(stored.endAt, timeZone)}`
    : '–';
}

/** Who corrected an entry, when and why, with the times before and after. */
export function CorrectionsHistory({
  businessId,
  storeId,
  entryKey,
  memberId,
  workDate,
  timeZone,
}: {
  businessId: string;
  storeId: string;
  entryKey: string;
  memberId: string;
  workDate: string;
  timeZone: string;
}) {
  const { t, i18n } = useTranslation(['timeTracking', 'app']);
  const locale = resolveLocale(i18n.language);
  const { data, isError } = useTimeCorrections(businessId, storeId, {
    from: workDate,
    to: workDate,
    memberId,
  });
  if (isError) return <p role="alert">{t('app:timeTracking.loadError')}</p>;
  const own = (data ?? []).filter((correction) => correction.entryKey === entryKey);
  return (
    <ul className="grid gap-1 text-sm" aria-label={t('timeTracking:correction.history')}>
      {own.map((correction) => (
        <li key={correction.id}>
          {formatDateTime(correction.createdAt, locale, timeZone)} · {correction.createdBy.name}:{' '}
          {times(correction.before, timeZone)} → {times(correction.after, timeZone)} ·{' '}
          {correction.reason}
          {correction.postLock && ` · ${t('timeTracking:correction.postLock')}`}
        </li>
      ))}
    </ul>
  );
}
