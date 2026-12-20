import type { AvailabilityDay, AvailabilityOverview } from '@kvnann/gastroflow-contracts';
import { resolveLocale } from '@kvnann/gastroflow-i18n';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { periodDates } from './availability-form-state';
import { formatDay } from '@/features/shifts/plan-format';
import { cn } from '@/lib/utils';

/** Members by days: what each person answered, with a filter for those who have not. */
export function ResponseMatrix({ overview }: { overview: AvailabilityOverview }) {
  const { t, i18n } = useTranslation(['availability', 'app']);
  const locale = resolveLocale(i18n.language);
  const [onlyMissing, setOnlyMissing] = useState(false);
  const { request, members } = overview;
  const dates = periodDates(request);
  const shown = onlyMissing ? members.filter((member) => !member.responded) : members;
  const responded = members.filter((member) => member.responded).length;

  const cell = (day: AvailabilityDay | undefined, responded: boolean) => {
    if (!responded || !day)
      return { text: '', label: t('availability:overview.legend.noResponse') };
    if (day.kind === 'vacation') return { text: 'U', label: t('availability:form.kind.vacation') };
    if (day.kind === 'unavailable')
      return { text: '–', label: t('availability:form.kind.unavailable') };
    return day.ranges.length === 0
      ? { text: t('app:availability.matrix.wholeDay'), label: t('availability:form.wholeDay') }
      : {
          text: day.ranges.map((range) => `${range.startTime}–${range.endTime}`).join(', '),
          label: t('availability:form.kind.available'),
        };
  };

  return (
    <section aria-labelledby="availability-matrix" className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="availability-matrix" className="text-lg font-semibold">
          {t('availability:overview.title')}
        </h2>
        <p className="text-sm text-muted-foreground">
          {t('availability:overview.responded', { count: responded, total: members.length })}
        </p>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={onlyMissing}
          onChange={(event) => {
            setOnlyMissing(event.target.checked);
          }}
        />
        {t('availability:overview.nonResponders')}
      </label>
      <p className="text-sm text-muted-foreground">{t('app:availability.matrix.reminderHint')}</p>
      {shown.length === 0 ? (
        <p className="text-muted-foreground">{t('availability:overview.allResponded')}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b text-left">
                <th className="py-2 pr-3 font-medium">{t('app:availability.matrix.member')}</th>
                {dates.map((date) => (
                  <th key={date} className="px-2 py-2 font-medium whitespace-nowrap">
                    {formatDay(date, locale)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((member) => {
                const byDate = new Map(member.response?.days.map((day) => [day.date, day]));
                return (
                  <tr key={member.memberId} className="border-b">
                    <th scope="row" className="py-2 pr-3 text-left font-medium whitespace-nowrap">
                      {member.firstName} {member.lastName}
                    </th>
                    {dates.map((date) => {
                      const { text, label } = cell(byDate.get(date), member.responded);
                      return (
                        <td
                          key={date}
                          aria-label={label}
                          className={cn(
                            'px-2 py-2 text-center',
                            !member.responded && 'bg-muted/50',
                          )}
                        >
                          {text}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
