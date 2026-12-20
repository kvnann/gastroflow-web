import { DndContext } from '@dnd-kit/core';
import type {
  PlanView,
  Shift,
  StaffingException,
  StaffingRequirement,
} from '@kvnann/gastroflow-contracts';
import { addDays } from '@kvnann/gastroflow-domain';
import { resolveLocale } from '@kvnann/gastroflow-i18n';
import { memo, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DragLayer } from './drag-layer';
import { GridEnvContext, type GridEnv } from './grid-env';
import { createGroupCache, gridRows, groupShifts } from './group-shifts';
import { staffingCoverage, type CoverageWindow } from './staffing-coverage';
import { usePlanDnd } from './use-plan-dnd';
import type { ShiftPatch } from './use-shift-queries';
import { WeekSection } from './week-section';

export interface StaffingData {
  requirements: readonly StaffingRequirement[];
  exceptions: readonly StaffingException[];
}

/**
 * The shift plan: one section per week with the open-shifts row and the roster. Callers keep
 * `onOpenShift`, `onCreateShift` and `onMove` stable; the grid then re-renders only for new data.
 */
export const PlanGrid = memo(function PlanGrid({
  view,
  country,
  canEdit,
  staffing,
  onOpenShift,
  onCreateShift,
  onMove,
}: {
  view: PlanView;
  /** The business country; without it no rule preview is shown while dragging. */
  country: string | undefined;
  canEdit: boolean;
  /** Staffing windows for the coverage bars; editors only. */
  staffing: StaffingData | undefined;
  onOpenShift: (shiftId: string) => void;
  onCreateShift: (memberId: string | null, date: string) => void;
  onMove: (shift: Shift, patch: ShiftPatch) => void;
}) {
  const { t, i18n } = useTranslation(['shifts', 'app']);
  const locale = resolveLocale(i18n.language);
  const [cache] = useState(createGroupCache);
  // Whoever cannot edit sees published shifts only, whatever the server sent.
  const shown = useMemo(
    () => (canEdit ? view : { ...view, shifts: view.shifts.filter((shift) => shift.published) }),
    [canEdit, view],
  );
  const { cells, weeks } = useMemo(() => groupShifts(shown, cache), [shown, cache]);
  const openLabel = t('shifts:grid.openShifts');
  const rows = useMemo(() => gridRows(view, openLabel), [view, openLabel]);
  const env = useMemo<GridEnv>(
    () => ({
      timeZone: view.timezone,
      locale,
      openShift: onOpenShift,
      createShift: onCreateShift,
    }),
    [view.timezone, locale, onOpenShift, onCreateShift],
  );
  const dnd = usePlanDnd({ view, country, canEdit, locale, onMove });

  // Coverage is memoised per date and the shifts that can touch it, so a change recomputes
  // only the days it affects (a shift that ends after midnight also belongs to the next day).
  const coverageCache = useMemo(
    () => new Map<string, { signature: string; windows: CoverageWindow[] }>(),
    // The cache is only valid for one set of staffing rules and one zone.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [staffing, view.timezone],
  );
  const coverage = useMemo(() => {
    if (!staffing || !canEdit) return undefined;
    const signatures = new Map<string, string[]>();
    for (const shift of view.shifts) {
      const mark = `${shift.id}:${String(shift.version)}:${shift.startsAt}:${shift.endsAt}:${shift.assigneeMemberId ?? ''}`;
      signatures.set(shift.date, [...(signatures.get(shift.date) ?? []), mark]);
    }
    const byDate = new Map<string, CoverageWindow[]>();
    for (const week of weeks) {
      for (const date of week) {
        const signature = [
          ...(signatures.get(addDays(date, -1)) ?? []),
          '|',
          ...(signatures.get(date) ?? []),
        ].join(',');
        let entry = coverageCache.get(date);
        if (entry?.signature !== signature) {
          entry = {
            signature,
            windows: staffingCoverage(
              staffing.requirements,
              staffing.exceptions,
              view.shifts,
              date,
              view.timezone,
            ),
          };
          coverageCache.set(date, entry);
        }
        byDate.set(date, entry.windows);
      }
    }
    return byDate;
  }, [staffing, canEdit, weeks, view.shifts, view.timezone, coverageCache]);

  const plansByWeek = useMemo(
    () => new Map(view.plans.map((plan) => [plan.weekStart, plan])),
    [view.plans],
  );
  // People without edit rights only ever see published weeks.
  const visibleWeeks = weeks.filter(
    (week) => canEdit || plansByWeek.get(week[0] ?? '')?.status === 'published',
  );

  return (
    <GridEnvContext.Provider value={env}>
      <DndContext
        sensors={dnd.sensors}
        collisionDetection={dnd.collisionDetection}
        onDragStart={dnd.onDragStart}
        onDragOver={dnd.onDragOver}
        onDragEnd={dnd.onDragEnd}
        onDragCancel={dnd.onDragCancel}
        accessibility={dnd.accessibility}
      >
        {visibleWeeks.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('app:shiftPlan.noPublishedWeeks')}</p>
        ) : (
          <div className="grid gap-4">
            {visibleWeeks.map((week) => (
              <WeekSection
                key={week[0]}
                dates={week}
                plan={plansByWeek.get(week[0] ?? '')}
                rows={rows}
                cells={cells}
                today={view.today}
                canEdit={canEdit}
                coverage={coverage}
                activeRun={view.activeRun}
              />
            ))}
          </div>
        )}
        <DragLayer store={dnd.store} shiftOf={dnd.shiftOf} />
      </DndContext>
    </GridEnvContext.Provider>
  );
});
