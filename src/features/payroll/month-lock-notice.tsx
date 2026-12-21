import { monthLockDue } from '@kvnann/gastroflow-domain';
import { resolveLocale } from '@kvnann/gastroflow-i18n';
import { useTranslation } from 'react-i18next';
import { formatMonthBoundary } from '@/features/time-tracking/format';

/** Tells when an open month can be locked and calculated; `lockDueAt` from the API wins. */
export function MonthLockNotice({
  month,
  timeZone,
  lockDueAt,
}: {
  month: string;
  timeZone: string;
  lockDueAt: string | null;
}) {
  const { t, i18n } = useTranslation('payroll');
  const due = lockDueAt ?? monthLockDue(month, timeZone).toISOString();
  return (
    <p role="status" className="rounded-md border p-3 text-sm">
      {t('monthNotLocked', {
        date: formatMonthBoundary(due, resolveLocale(i18n.language), timeZone),
      })}
    </p>
  );
}
