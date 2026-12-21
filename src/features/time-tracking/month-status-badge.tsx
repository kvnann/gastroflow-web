import type { MonthStatus } from '@kvnann/gastroflow-contracts';
import type { Locale } from '@kvnann/gastroflow-i18n';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';
import { formatMonthBoundary } from './format';

/** Whether the month still accepts manager edits, and when that changes. */
export function MonthStatusBadge({
  status,
  locale,
  timeZone,
}: {
  status: MonthStatus;
  locale: Locale;
  timeZone: string;
}) {
  const { t } = useTranslation('timeTracking');
  const locked = status.status === 'locked';
  const text = locked
    ? t('month.lockedOn', {
        date: formatMonthBoundary(status.lockedAt ?? status.lockDueAt, locale, timeZone),
      })
    : `${t('month.open')} · ${t('month.dueOn', {
        date: formatMonthBoundary(status.lockDueAt, locale, timeZone),
      })}`;
  return (
    <span
      className={cn(
        'inline-flex flex-wrap items-center gap-x-2 rounded-md px-2 py-1 text-sm',
        locked ? 'bg-muted text-foreground' : 'border text-muted-foreground',
      )}
    >
      <span>{text}</span>
      {status.postLockCorrectionCount > 0 && (
        <span>{t('month.postLockCorrections', { count: status.postLockCorrectionCount })}</span>
      )}
    </span>
  );
}
