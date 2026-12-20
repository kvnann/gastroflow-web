import type { Shift, ShiftPlan } from '@kvnann/gastroflow-contracts';
import { Lock } from 'lucide-react';
import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import { isLockedByRun, type ActiveRun } from '@/features/schedule-runs/run-lock';
import { cn } from '@/lib/utils';
import { GridCell } from './grid-cell';
import { useGridEnv } from './grid-env';
import { cellKey, type GridRow } from './group-shifts';
import { formatDay, formatShortDate } from './plan-format';
import type { CoverageWindow } from './staffing-coverage';

const noShifts: readonly Shift[] = [];

function CoverageBar({ windows }: { windows: readonly CoverageWindow[] }) {
  const { t } = useTranslation(['app']);
  return (
    <div
      className="relative mt-1 h-1.5 rounded bg-muted"
      role="list"
      aria-label={t('app:shiftPlan.coverage')}
    >
      {windows.map((window) => {
        const start = toMinutes(window.startTime);
        const end = toMinutes(window.endTime);
        const length = (end <= start ? end + 1440 : end) - start;
        const state =
          window.planned < window.required
            ? 'under'
            : window.planned > window.required
              ? 'over'
              : 'ok';
        const text = t('app:shiftPlan.coverageWindow', {
          from: window.startTime,
          to: window.endTime,
          planned: window.planned,
          required: window.required,
        });
        return (
          <span
            key={`${window.startTime}-${window.endTime}`}
            role="listitem"
            title={text}
            aria-label={text}
            data-coverage={state}
            className={cn(
              'absolute inset-y-0 rounded',
              state === 'under' && 'bg-destructive',
              state === 'ok' && 'bg-emerald-500',
              state === 'over' && 'bg-amber-500',
            )}
            style={{
              left: `${String((start / 1440) * 100)}%`,
              width: `${String((Math.min(length, 1440 - start) / 1440) * 100)}%`,
            }}
          />
        );
      })}
    </div>
  );
}

function toMinutes(time: string): number {
  const [hours = '0', minutes = '0'] = time.split(':');
  return Number(hours) * 60 + Number(minutes);
}

/**
 * One ISO week: header with range and plan status, day columns and one row per roster entry.
 * `content-visibility: auto` lets the browser skip layout and paint of weeks that are off screen.
 */
export const WeekSection = memo(function WeekSection({
  dates,
  plan,
  rows,
  cells,
  today,
  canEdit,
  coverage,
  activeRun,
}: {
  dates: readonly string[];
  plan: ShiftPlan | undefined;
  rows: readonly GridRow[];
  cells: ReadonlyMap<string, readonly Shift[]>;
  today: string;
  canEdit: boolean;
  /** Staffing windows per date; only given to editors. */
  coverage: ReadonlyMap<string, readonly CoverageWindow[]> | undefined;
  /** A queued or running generation locks the days it covers. */
  activeRun: ActiveRun | null;
}) {
  const { t } = useTranslation(['shifts', 'app']);
  const { locale } = useGridEnv();
  const first = dates[0] ?? '';
  const last = dates[dates.length - 1] ?? '';
  const range = t('shifts:grid.weekLabel', {
    from: formatShortDate(first, locale),
    to: formatShortDate(last, locale),
  });
  return (
    <section
      aria-label={t('app:shiftPlan.weekSection', { range })}
      data-week-start={first}
      className="overflow-x-auto rounded-lg border"
      style={{ contentVisibility: 'auto', containIntrinsicSize: 'auto 600px' }}
    >
      <header className="flex items-center gap-3 border-b bg-muted/40 px-3 py-2">
        <h2 className="text-sm font-semibold">{range}</h2>
        {plan && (
          <span
            data-plan-status={plan.status}
            className={cn(
              'rounded-full px-2 py-0.5 text-xs font-medium',
              plan.status === 'published'
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                : 'bg-amber-500/15 text-amber-700 dark:text-amber-400',
            )}
          >
            {t(plan.status === 'published' ? 'shifts:grid.published' : 'shifts:grid.draft')}
          </span>
        )}
      </header>
      <div
        role="grid"
        className="grid min-w-[56rem]"
        style={{ gridTemplateColumns: `11rem repeat(${String(dates.length)}, minmax(7rem, 1fr))` }}
      >
        <div role="row" className="contents">
          <div role="columnheader" className="sticky left-0 z-20 border-r border-b bg-background" />
          {dates.map((date) => (
            <div
              key={date}
              role="columnheader"
              data-date={date}
              className={cn(
                'border-r border-b px-2 py-1 text-xs font-medium',
                date === today && 'bg-primary/10',
              )}
            >
              <span className="flex items-center justify-between gap-1">
                {formatDay(date, locale)}
                {date < today && (
                  <Lock aria-label={t('shifts:grid.dayLocked')} role="img" className="size-3" />
                )}
              </span>
              {coverage && <CoverageBar windows={coverage.get(date) ?? []} />}
            </div>
          ))}
        </div>
        {rows.map((row) => (
          <div key={row.memberId ?? 'open'} role="row" className="contents">
            <div
              role="rowheader"
              className="sticky left-0 z-20 truncate border-r border-b bg-background px-2 py-1 text-sm"
            >
              {row.name}
              {!row.active && (
                <span className="ml-1 text-xs text-muted-foreground">
                  ({t('app:shiftPlan.inactive')})
                </span>
              )}
            </div>
            {dates.map((date) => (
              <GridCell
                key={date}
                memberId={row.memberId}
                date={date}
                shifts={cells.get(cellKey(row.memberId, date)) ?? noShifts}
                locked={date < today || isLockedByRun(date, activeRun)}
                canEdit={canEdit}
              />
            ))}
          </div>
        ))}
      </div>
    </section>
  );
});
