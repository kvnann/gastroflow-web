import type { AvailabilityRange } from '@kvnann/gastroflow-contracts';
import type { Locale } from '@kvnann/gastroflow-i18n';
import { Plus, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatDay } from '@/features/shifts/plan-format';
import { maxRangesPerDay } from './availability-form-state';
import type { DayKind, DayState } from './availability-form-state';

const kinds: DayKind[] = ['available', 'unavailable', 'vacation'];

export interface DayCardProps {
  day: DayState;
  locale: Locale;
  readOnly: boolean;
  invalid: boolean;
  onKind: (kind: DayKind) => void;
  onAddRange: () => void;
  onRange: (index: number, range: AvailabilityRange) => void;
  onRemoveRange: (index: number) => void;
  onCopyToAll: () => void;
}

/** One day of the availability form: its kind, and for available days up to three time ranges. */
export function DayCard({
  day,
  locale,
  readOnly,
  invalid,
  onKind,
  onAddRange,
  onRange,
  onRemoveRange,
  onCopyToAll,
}: DayCardProps) {
  const { t } = useTranslation(['availability', 'app']);
  const label = formatDay(day.date, locale);
  return (
    <div role="group" aria-label={label} className="grid content-start gap-2 rounded-md border p-3">
      <p className="text-sm font-medium">{label}</p>
      <div role="group" aria-label={t('app:availability.form.kind')} className="grid gap-1">
        {kinds.map((kind) => (
          <Button
            key={kind}
            type="button"
            size="sm"
            variant={day.kind === kind ? 'secondary' : 'ghost'}
            aria-pressed={day.kind === kind}
            disabled={readOnly}
            onClick={() => {
              onKind(kind);
            }}
          >
            {t(`availability:form.kind.${kind}`)}
          </Button>
        ))}
      </div>
      {day.kind === 'available' && (
        <div className="grid gap-2">
          {day.ranges.length === 0 && (
            <p className="text-sm text-muted-foreground">{t('availability:form.wholeDay')}</p>
          )}
          {day.ranges.map((range, index) => (
            <div key={index} className="flex items-end gap-1">
              <label className="grid gap-1 text-xs">
                {t('availability:form.from')}
                <Input
                  type="time"
                  step={900}
                  value={range.startTime}
                  disabled={readOnly}
                  onChange={(event) => {
                    onRange(index, { ...range, startTime: event.target.value });
                  }}
                />
              </label>
              <label className="grid gap-1 text-xs">
                {t('availability:form.to')}
                <Input
                  type="time"
                  step={900}
                  value={range.endTime}
                  disabled={readOnly}
                  onChange={(event) => {
                    onRange(index, { ...range, endTime: event.target.value });
                  }}
                />
              </label>
              {!readOnly && (
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label={t('availability:form.removeRange')}
                  onClick={() => {
                    onRemoveRange(index);
                  }}
                >
                  <X aria-hidden />
                </Button>
              )}
            </div>
          ))}
          {invalid && (
            <p role="alert" className="text-xs text-destructive">
              {t('app:availability.errors.range')}
            </p>
          )}
          {!readOnly && day.ranges.length < maxRangesPerDay && (
            <Button type="button" size="sm" variant="outline" onClick={onAddRange}>
              <Plus aria-hidden />
              {t('availability:form.addRange')}
            </Button>
          )}
        </div>
      )}
      {!readOnly && (
        <Button type="button" size="sm" variant="ghost" onClick={onCopyToAll}>
          {t('app:availability.form.copyToAll')}
        </Button>
      )}
    </div>
  );
}
