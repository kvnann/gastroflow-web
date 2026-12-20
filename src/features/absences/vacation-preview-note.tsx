import type { Region } from '@kvnann/gastroflow-contracts';
import { resolveLocale } from '@kvnann/gastroflow-i18n';
import { useTranslation } from 'react-i18next';
import { formatShortDate } from '@/features/shifts/plan-format';
import { formatDays } from '@/lib/days-format';
import { useHolidays } from './use-holidays';
import { useWorkingWeekdays } from './use-working-weekdays';
import { vacationPreview } from './vacation-preview';

/** What a vacation would cost, with the holidays inside it; the API's count wins once it is saved. */
export function VacationPreviewNote({
  businessId,
  memberId,
  region,
  from,
  to,
}: {
  businessId: string;
  memberId: string | null;
  region: Region | undefined;
  from: string;
  to: string;
}) {
  const { t, i18n } = useTranslation(['absences', 'app', 'holidays']);
  const locale = resolveLocale(i18n.language);
  const complete = from !== '' && to !== '' && from <= to;
  const weekdays = useWorkingWeekdays(businessId, memberId, from);
  const years = complete
    ? Array.from(
        { length: Number(to.slice(0, 4)) - Number(from.slice(0, 4)) + 1 },
        (_, index) => Number(from.slice(0, 4)) + index,
      )
    : [];
  const holidays = useHolidays(region, years);
  if (!complete) return null;
  const preview = vacationPreview({ from, to, workingWeekdays: weekdays, holidays });
  return (
    <div role="status" className="grid gap-1 text-sm">
      <p>{t('app:absences.previewDays', { days: formatDays(preview.days, locale) })}</p>
      {preview.holidaysInside.length > 0 && (
        <p className="text-muted-foreground">
          {t('absences:dialog.holidaysInside', {
            holidays: preview.holidaysInside
              .map(
                (holiday) =>
                  `${t(`holidays:${holiday.key}`)} (${formatShortDate(holiday.date, locale)})`,
              )
              .join(', '),
          })}
        </p>
      )}
    </div>
  );
}
