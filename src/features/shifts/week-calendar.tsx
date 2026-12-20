import type { PlanView, ShiftPlan } from '@kvnann/gastroflow-contracts';
import { addDays, isoWeekStart, shiftInterval } from '@kvnann/gastroflow-domain';
import { resolveLocale } from '@kvnann/gastroflow-i18n';
import { tokens } from '@kvnann/gastroflow-ui-tokens';
import { Plus } from 'lucide-react';
import { memo, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { formatMinutesAsHours, formatShiftTimes } from '@/lib/time-format';
import { cn } from '@/lib/utils';
import {
  calendarItems,
  emptyDayLabel,
  isWeekPublished,
  shiftsByDay,
  type CalendarItem,
} from './calendar-layout';
import { formatDay, formatShortDate } from './plan-format';
import { ViolationBadge } from './violation-badge';

const ownStyle = { backgroundColor: tokens.color.ownShift, color: tokens.color.ownShiftText };
const openStyle = { backgroundColor: tokens.color.openShift };

function CalendarCard({
  item,
  timeZone,
  canEdit,
  onOpenShift,
}: {
  item: CalendarItem;
  timeZone: string;
  canEdit: boolean;
  onOpenShift: (shiftId: string) => void;
}) {
  const { t, i18n } = useTranslation(['app']);
  const locale = resolveLocale(i18n.language);
  const own = item.tone === 'own';
  const shift = item.shift;
  const interval = shift ? shiftInterval(shift, timeZone) : null;
  const worked =
    interval && shift ? Math.max(0, interval.minutes - shift.plannedBreakMinutes) : null;
  const muted = own ? 'opacity-80' : 'text-muted-foreground';
  const body = (
    <>
      <span
        aria-hidden
        className="absolute inset-y-2 left-1 w-[3px] rounded-full"
        style={{ backgroundColor: item.color }}
      />
      <span className="block truncate pl-2 text-sm font-semibold">{item.title}</span>
      <span className="block truncate pl-2 text-xs">{formatShiftTimes(item)}</span>
      {item.description !== null && (
        <span className={cn('block truncate pl-2 text-xs', muted)}>{item.description}</span>
      )}
      {canEdit && shift && (
        <span className={cn('flex flex-wrap items-center gap-1.5 pl-2 text-xs', muted)}>
          {worked !== null && <span>{formatMinutesAsHours(worked, locale)}</span>}
          {shift.plannedBreakMinutes > 0 && (
            <span>{t('app:shiftPlan.breakShort', { minutes: shift.plannedBreakMinutes })}</span>
          )}
          <ViolationBadge violations={shift.violations} />
          {shift.pendingClaimCount > 0 && (
            <span>{t('app:shiftPlan.pendingClaims', { count: shift.pendingClaimCount })}</span>
          )}
        </span>
      )}
    </>
  );
  const className = cn(
    'relative grid gap-0.5 rounded-md p-2 text-left shadow-xs',
    own && 'font-medium',
    item.tone === 'open' && 'border border-dashed',
    canEdit && !item.published && 'border border-dashed',
    canEdit && 'cursor-pointer hover:brightness-95 focus-visible:ring-2 focus-visible:ring-ring',
  );
  const style = own ? ownStyle : item.tone === 'open' ? openStyle : undefined;
  if (!canEdit) {
    return (
      <div
        data-shift-id={item.id}
        data-tone={item.tone}
        data-published={item.published}
        className={className}
        style={style}
      >
        {body}
      </div>
    );
  }
  return (
    <button
      type="button"
      data-shift-id={item.id}
      data-tone={item.tone}
      data-published={item.published}
      className={className}
      style={style}
      onClick={() => {
        onOpenShift(item.id);
      }}
    >
      {body}
    </button>
  );
}

/**
 * One ISO week as seven day columns of shift cards, earliest shift on top. Today's column is
 * tinted and its header emphasised; editors open a card or add a shift from a day column.
 */
export const WeekCalendar = memo(function WeekCalendar({
  dates,
  plan,
  items,
  today,
  canEdit,
  timeZone,
  weekPublished,
  onOpenShift,
  onCreateShift,
}: {
  dates: readonly string[];
  plan: ShiftPlan | undefined;
  items: readonly CalendarItem[];
  today: string;
  canEdit: boolean;
  timeZone: string;
  /** Overrides the plan status for the empty-day text, e.g. on a page of published shifts only. */
  weekPublished?: boolean;
  onOpenShift: (shiftId: string) => void;
  onCreateShift: (memberId: string | null, date: string) => void;
}) {
  const { t, i18n } = useTranslation(['shifts', 'app']);
  const locale = resolveLocale(i18n.language);
  const first = dates[0] ?? '';
  const last = dates[dates.length - 1] ?? '';
  const range = t('shifts:grid.weekLabel', {
    from: formatShortDate(first, locale),
    to: formatShortDate(last, locale),
  });
  const days = useMemo(() => shiftsByDay(first, items), [first, items]);
  const published = weekPublished ?? plan?.status === 'published';
  return (
    <section
      aria-label={t('app:shiftPlan.weekSection', { range })}
      data-week-start={first}
      className="overflow-hidden rounded-lg border"
    >
      <header className="flex items-center gap-3 border-b bg-muted/40 px-3 py-2">
        <h2 className="text-sm font-semibold">{range}</h2>
        {plan && (
          <span
            data-plan-status={plan.status}
            className={cn(
              'rounded-full px-2 py-0.5 text-xs font-medium',
              published
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                : 'bg-amber-500/15 text-amber-700 dark:text-amber-400',
            )}
          >
            {t(published ? 'shifts:grid.published' : 'shifts:grid.draft')}
          </span>
        )}
      </header>
      <div role="grid" className="grid grid-cols-7">
        <div role="row" className="contents">
          {days.map(({ date }) => (
            <div
              key={date}
              role="columnheader"
              data-date={date}
              data-today={date === today || undefined}
              className={cn(
                'border-b px-2 py-1 text-xs font-medium',
                date === today && 'bg-[#2E4A9E]/8 text-primary font-bold',
              )}
            >
              {formatDay(date, locale)}
            </div>
          ))}
        </div>
        <div role="row" className="contents">
          {days.map(({ date, shifts }, index) => (
            <div
              key={date}
              role="gridcell"
              data-date={date}
              data-today={date === today || undefined}
              className={cn(
                'grid min-h-24 content-start gap-1 p-1',
                index > 0 && 'border-l',
                date === today && 'bg-[#2E4A9E]/8',
              )}
            >
              {canEdit && date >= today && (
                <button
                  type="button"
                  aria-label={t('shifts:grid.addShift')}
                  className="justify-self-end rounded p-0.5 text-muted-foreground hover:bg-primary/10 hover:text-foreground"
                  onClick={() => {
                    onCreateShift(null, date);
                  }}
                >
                  <Plus aria-hidden className="size-3" />
                </button>
              )}
              {shifts.length === 0 ? (
                <p className="self-center px-1 text-center text-xs text-muted-foreground">
                  {t(
                    emptyDayLabel(date, today, published) === 'notPublished'
                      ? 'app:shiftPlan.calendar.notPublished'
                      : 'app:shiftPlan.calendar.noWork',
                  )}
                </p>
              ) : (
                shifts.map((item) => (
                  <CalendarCard
                    key={item.id}
                    item={item}
                    timeZone={timeZone}
                    canEdit={canEdit}
                    onOpenShift={onOpenShift}
                  />
                ))
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
});

/** The weeks of a plan view, Monday first. */
function weeksOf(from: string, to: string): string[][] {
  const weeks: string[][] = [];
  for (let start = isoWeekStart(from); start <= to; start = addDays(start, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, i) => addDays(start, i)));
  }
  return weeks;
}

/**
 * The shift plan as a calendar: one section per week with seven day columns. People without edit
 * rights only ever see published weeks and published shifts.
 */
export const PlanCalendar = memo(function PlanCalendar({
  view,
  canEdit,
  memberId,
  onOpenShift,
  onCreateShift,
}: {
  view: PlanView;
  canEdit: boolean;
  memberId: string | null;
  onOpenShift: (shiftId: string) => void;
  onCreateShift: (memberId: string | null, date: string) => void;
}) {
  const { t } = useTranslation(['shifts', 'app']);
  const shown = useMemo(
    () => (canEdit ? view : { ...view, shifts: view.shifts.filter((shift) => shift.published) }),
    [canEdit, view],
  );
  const items = useMemo(
    () =>
      calendarItems(
        shown,
        memberId,
        t('app:shiftPlan.calendar.openShift'),
        t('app:shiftPlan.calendar.you'),
      ),
    [shown, memberId, t],
  );
  const plansByWeek = useMemo(
    () => new Map(view.plans.map((plan) => [plan.weekStart, plan])),
    [view.plans],
  );
  const weeks = useMemo(() => weeksOf(view.from, view.to), [view.from, view.to]);
  const visibleWeeks = weeks.filter(
    (week) =>
      canEdit ||
      isWeekPublished(view.plans, week[0] ?? '') ||
      plansByWeek.get(week[0] ?? '')?.status === 'published',
  );
  if (visibleWeeks.length === 0) {
    return <p className="text-sm text-muted-foreground">{t('app:shiftPlan.noPublishedWeeks')}</p>;
  }
  return (
    <div className="grid gap-4">
      {visibleWeeks.map((week) => (
        <WeekCalendar
          key={week[0]}
          dates={week}
          plan={plansByWeek.get(week[0] ?? '')}
          items={items}
          today={view.today}
          canEdit={canEdit}
          timeZone={view.timezone}
          onOpenShift={onOpenShift}
          onCreateShift={onCreateShift}
        />
      ))}
    </div>
  );
});
