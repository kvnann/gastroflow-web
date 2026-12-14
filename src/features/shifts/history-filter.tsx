import { addDays } from '@kvnann/gastroflow-domain';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { moveRange, normalizeRange, type PlanRange } from './plan-range';

/**
 * Shows the displayed period and lets the user page through weeks, pick any period of up to 42
 * days (older weeks are the history) or return to the current weeks.
 */
export function HistoryFilter({
  range,
  today,
  isCurrent,
  onChange,
}: {
  range: PlanRange;
  today: string;
  /** True while the range is the default one. */
  isCurrent: boolean;
  /** `null` goes back to the current weeks. */
  onChange: (next: PlanRange | null) => void;
}) {
  const { t } = useTranslation(['shifts', 'app']);
  const set = (next: { from?: string; to?: string }): void => {
    const from = next.from ?? range.from;
    const to = next.to ?? range.to;
    if (from === '' || to === '') return;
    onChange(normalizeRange({ from, to: to < from ? addDays(from, 6) : to }, today));
  };
  return (
    <div
      className="flex flex-wrap items-end gap-3"
      role="group"
      aria-label={t('app:shiftPlan.period')}
    >
      <Button
        type="button"
        variant="outline"
        size="icon"
        aria-label={t('shifts:grid.previousWeek')}
        onClick={() => {
          onChange(moveRange(range, -1));
        }}
      >
        <ChevronLeft aria-hidden />
      </Button>
      <Button
        type="button"
        variant="outline"
        size="icon"
        aria-label={t('shifts:grid.nextWeek')}
        onClick={() => {
          onChange(moveRange(range, 1));
        }}
      >
        <ChevronRight aria-hidden />
      </Button>
      <div className="grid gap-1">
        <Label htmlFor="plan-from">{t('app:shiftPlan.from')}</Label>
        <Input
          id="plan-from"
          type="date"
          value={range.from}
          className="w-40"
          onChange={(event) => {
            set({ from: event.target.value });
          }}
        />
      </div>
      <div className="grid gap-1">
        <Label htmlFor="plan-to">{t('app:shiftPlan.to')}</Label>
        <Input
          id="plan-to"
          type="date"
          value={range.to}
          min={range.from}
          className="w-40"
          onChange={(event) => {
            set({ to: event.target.value });
          }}
        />
      </div>
      {!isCurrent && (
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            onChange(null);
          }}
        >
          {t('app:shiftPlan.backToCurrent')}
        </Button>
      )}
    </div>
  );
}
