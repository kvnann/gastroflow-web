import { resolveLocale } from '@kvnann/gastroflow-i18n';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { shiftMonth } from '@/features/absences/month';
import { formatMonthName } from './format';

/** Steps through months; the month is shown with its long name. */
export function MonthNav({
  month,
  onChange,
}: {
  month: string;
  onChange: (month: string) => void;
}) {
  const { t, i18n } = useTranslation('app');
  return (
    <div className="flex items-center gap-2">
      <Button
        type="button"
        variant="outline"
        size="icon"
        aria-label={t('timeTracking.previousMonth')}
        onClick={() => {
          onChange(shiftMonth(month, -1));
        }}
      >
        <ChevronLeft aria-hidden />
      </Button>
      <span className="min-w-36 text-center font-medium">
        {formatMonthName(month, resolveLocale(i18n.language))}
      </span>
      <Button
        type="button"
        variant="outline"
        size="icon"
        aria-label={t('timeTracking.nextMonth')}
        onClick={() => {
          onChange(shiftMonth(month, 1));
        }}
      >
        <ChevronRight aria-hidden />
      </Button>
    </div>
  );
}
