import type { Absence, AbsenceType } from '@kvnann/gastroflow-contracts';
import { addDays, isoWeekday } from '@kvnann/gastroflow-domain';
import { resolveLocale } from '@kvnann/gastroflow-i18n';
import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { errorMessage } from '@/features/auth/auth-errors';
import { formatShortDate } from '@/features/shifts/plan-format';
import { planViewQuery } from '@/features/shifts/use-shift-queries';
import { storeQuery } from '@/features/stores/use-store-queries';
import { formatDays } from '@/lib/days-format';
import { cn } from '@/lib/utils';
import { AbsenceDecisions } from './absence-actions';
import { monthRange, shiftMonth } from './month';
import { absencesQuery } from './use-absence-queries';
import { useHolidays } from './use-holidays';

const typeColors: Record<AbsenceType | 'hidden', string> = {
  vacation: 'bg-sky-300 dark:bg-sky-700',
  sick: 'bg-rose-300 dark:bg-rose-700',
  unpaid: 'bg-amber-300 dark:bg-amber-700',
  other: 'bg-violet-300 dark:bg-violet-700',
  hidden: 'bg-zinc-300 dark:bg-zinc-600',
};
const hatch =
  'bg-[repeating-linear-gradient(45deg,transparent_0_4px,rgb(255_255_255/0.6)_4px_8px)] dark:bg-[repeating-linear-gradient(45deg,transparent_0_4px,rgb(0_0_0/0.45)_4px_8px)]';

function typeKey(absence: Absence): AbsenceType | 'hidden' {
  return absence.type ?? 'hidden';
}

function AbsenceDetail({
  absence,
  businessId,
  storeId,
  canEdit,
}: {
  absence: Absence;
  businessId: string;
  storeId: string;
  canEdit: boolean;
}) {
  const { t, i18n } = useTranslation(['absences', 'app']);
  const locale = resolveLocale(i18n.language);
  return (
    <div className="grid gap-2 text-sm">
      <p className="font-medium">
        {absence.member.firstName} {absence.member.lastName}
      </p>
      <p>
        {t(`absences:type.${typeKey(absence)}`)} · {t(`absences:status.${absence.status}`)}
      </p>
      <p>
        {formatShortDate(absence.from, locale)} – {formatShortDate(absence.to, locale)}
        {absence.vacationDays !== null && ` · ${formatDays(absence.vacationDays, locale)}`}
      </p>
      {absence.note && <p className="text-muted-foreground">{absence.note}</p>}
      {canEdit && <AbsenceDecisions businessId={businessId} storeId={storeId} absence={absence} />}
    </div>
  );
}

/** The store's month: one row per member, weekends and public holidays shaded. */
export function AbsenceCalendar({
  businessId,
  storeId,
  month,
  canEdit,
  onMonthChange,
}: {
  businessId: string;
  storeId: string;
  month: string;
  canEdit: boolean;
  onMonthChange: (month: string) => void;
}) {
  const { t, i18n } = useTranslation(['absences', 'app', 'holidays', 'common']);
  const locale = resolveLocale(i18n.language);
  const range = monthRange(month);
  const { data: store } = useQuery(storeQuery(businessId, storeId));
  const absences = useQuery(absencesQuery(businessId, storeId, range));
  // The roster names every member of the store, also those without an absence this month.
  const plan = useQuery(planViewQuery(businessId, storeId, range));
  const holidays = useHolidays(store?.region, [Number(month.slice(0, 4))]);
  const dates = useMemo(
    () =>
      Array.from({ length: Number(range.to.slice(8)) }, (_, index) => addDays(range.from, index)),
    [range.from, range.to],
  );

  const rows = useMemo(() => {
    const people = new Map<string, { id: string; name: string }>();
    for (const entry of plan.data?.roster ?? [])
      if (entry.active)
        people.set(entry.memberId, {
          id: entry.memberId,
          name: `${entry.firstName} ${entry.lastName}`,
        });
    for (const absence of absences.data ?? [])
      if (absence.status === 'requested' || absence.status === 'approved')
        people.set(absence.memberId, {
          id: absence.memberId,
          name: `${absence.member.firstName} ${absence.member.lastName}`,
        });
    return [...people.values()].sort((a, b) => a.name.localeCompare(b.name, locale));
  }, [plan.data, absences.data, locale]);

  const byMember = useMemo(() => {
    const map = new Map<string, Absence[]>();
    for (const absence of absences.data ?? []) {
      if (absence.status !== 'requested' && absence.status !== 'approved') continue;
      map.set(absence.memberId, [...(map.get(absence.memberId) ?? []), absence]);
    }
    return map;
  }, [absences.data]);

  const monthLabel = new Intl.DateTimeFormat(locale, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${range.from}T12:00:00Z`));

  return (
    <section aria-labelledby="absence-calendar" className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="absence-calendar" className="text-lg font-semibold">
          {t('absences:calendar.title')} · {monthLabel}
        </h2>
        <div className="flex gap-1">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              onMonthChange(shiftMonth(month, -1));
            }}
          >
            {t('absences:calendar.previous')}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              onMonthChange(shiftMonth(month, 1));
            }}
          >
            {t('absences:calendar.next')}
          </Button>
        </div>
      </div>
      {absences.error && <p role="alert">{errorMessage(t, absences.error)}</p>}
      <ul className="flex flex-wrap gap-3 text-xs" aria-label={t('app:absences.legend')}>
        {(['vacation', 'sick', 'unpaid', 'other'] as const).map((type) => (
          <li key={type} className="flex items-center gap-1">
            <span className={cn('size-3 rounded-sm', typeColors[type])} aria-hidden />
            {t(`absences:type.${type}`)}
          </li>
        ))}
        <li className="flex items-center gap-1">
          <span className={cn('size-3 rounded-sm', typeColors.vacation, hatch)} aria-hidden />
          {t('absences:status.requested')}
        </li>
      </ul>
      {absences.data?.length === 0 && (
        <p className="text-muted-foreground">{t('absences:calendar.empty')}</p>
      )}
      <div className="overflow-x-auto">
        <table className="w-full border-separate border-spacing-0 text-xs">
          <thead>
            <tr>
              <th className="sticky left-0 bg-background py-1 pr-3 text-left font-medium">
                {t('absences:dialog.member')}
              </th>
              {dates.map((date) => {
                const weekend = isoWeekday(date) >= 6;
                const key = holidays.keys.get(date);
                return (
                  <th
                    key={date}
                    scope="col"
                    title={key ? t(`holidays:${key}`) : undefined}
                    className={cn(
                      'min-w-7 px-0.5 py-1 text-center font-medium',
                      (weekend || key) && 'bg-muted',
                    )}
                  >
                    {Number(date.slice(8))}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {rows.map((person) => (
              <tr key={person.id}>
                <th
                  scope="row"
                  className="sticky left-0 bg-background py-1 pr-3 text-left font-medium whitespace-nowrap"
                >
                  {person.name}
                </th>
                {dates.map((date) => {
                  const absence = byMember
                    .get(person.id)
                    ?.find((candidate) => candidate.from <= date && date <= candidate.to);
                  const weekend = isoWeekday(date) >= 6;
                  const holiday = holidays.keys.has(date);
                  if (!absence)
                    return (
                      <td
                        key={date}
                        className={cn('h-7 border-t', (weekend || holiday) && 'bg-muted')}
                      />
                    );
                  const label = `${person.name}, ${t(`absences:type.${typeKey(absence)}`)}, ${formatShortDate(date, locale)}`;
                  return (
                    <td key={date} className="h-7 border-t p-0">
                      <Popover>
                        <PopoverTrigger asChild>
                          <button
                            type="button"
                            aria-label={label}
                            className={cn(
                              'h-7 w-full',
                              typeColors[typeKey(absence)],
                              absence.status === 'requested' && hatch,
                            )}
                          />
                        </PopoverTrigger>
                        <PopoverContent className="w-72">
                          <AbsenceDetail
                            absence={absence}
                            businessId={businessId}
                            storeId={storeId}
                            canEdit={canEdit}
                          />
                        </PopoverContent>
                      </Popover>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
