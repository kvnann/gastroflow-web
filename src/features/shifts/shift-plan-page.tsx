import { todayIn } from '@kvnann/gastroflow-domain';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Send, Sparkles } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { useAccess } from '@/features/access/use-access';
import { businessQuery } from '@/features/context/use-business';
import { useMemberships } from '@/features/context/use-memberships';
import {
  schedulingSettingsQuery,
  staffingExceptionsQuery,
  staffingRequirementsQuery,
} from '@/features/scheduling/use-scheduling-queries';
import { GenerateDialog } from '@/features/schedule-runs/generate-dialog';
import { RunProgress } from '@/features/schedule-runs/run-progress';
import { RunSummaryLoader } from '@/features/schedule-runs/run-summary-loader';
import { isFinished } from '@/features/schedule-runs/run-lock';
import { scheduleRunsQuery } from '@/features/schedule-runs/use-schedule-runs';
import { storeQuery } from '@/features/stores/use-store-queries';
import { HistoryFilter } from './history-filter';
import { PublishDialog } from './publish-dialog';
import { draftPlans } from './publish-queries';
import { PlanGrid, type StaffingData } from './plan-grid';
import { defaultRange, normalizeRange, type PlanRange } from './plan-range';
import { ShiftEditor, type EditorTarget } from './shift-editor';
import { planViewQuery, useShiftMutations, type ShiftPatch } from './use-shift-queries';
import { PlanCalendar } from './week-calendar';
import type { ScheduleRun, Shift } from '@kvnann/gastroflow-contracts';

interface PageProps {
  businessId: string;
  storeId: string;
  search: { from?: string | undefined; to?: string | undefined };
  /** `null` goes back to the default range. */
  onSearchChange: (next: PlanRange | null) => void;
}

/** The store's local date; moves on after midnight in the store's zone without a reload. */
function useToday(timeZone: string | undefined): string | null {
  const [today, setToday] = useState<string | null>(timeZone ? todayIn(timeZone) : null);
  useEffect(() => {
    if (!timeZone) return;
    const update = (): void => {
      setToday(todayIn(timeZone));
    };
    update();
    const timer = setInterval(update, 60_000);
    return () => {
      clearInterval(timer);
    };
  }, [timeZone]);
  return timeZone ? (today ?? todayIn(timeZone)) : null;
}

/** The shift plan of a store: period filter, the week grid and the shift editor. */
export function ShiftPlanPage({ businessId, storeId, search, onSearchChange }: PageProps) {
  const { t } = useTranslation(['app']);
  const { data: store, isError } = useQuery(storeQuery(businessId, storeId));
  const today = useToday(store?.timezone);
  if (isError) return <p role="alert">{t('app:shiftPlan.loadError')}</p>;
  if (!store || today === null) return null;
  const range = normalizeRange(search, today);
  const fallback = defaultRange(today);
  const isCurrent = range.from === fallback.from && range.to === fallback.to;
  return (
    <PlanLoader
      businessId={businessId}
      storeId={storeId}
      today={today}
      range={range}
      isCurrent={isCurrent}
      onSearchChange={onSearchChange}
    />
  );
}

function PlanLoader({
  businessId,
  storeId,
  today,
  range,
  isCurrent,
  onSearchChange,
}: {
  businessId: string;
  storeId: string;
  today: string;
  range: PlanRange;
  isCurrent: boolean;
  onSearchChange: (next: PlanRange | null) => void;
}) {
  const { t } = useTranslation(['shifts', 'app', 'scheduler']);
  const access = useAccess();
  const canEdit = access.ready && access.can('shifts', 'edit');
  const viewQuery = useQuery(planViewQuery(businessId, storeId, range));
  const { data: business } = useQuery(businessQuery(businessId));
  const { data: settings } = useQuery({
    ...schedulingSettingsQuery(businessId, storeId),
    enabled: canEdit,
  });
  const { data: requirements } = useQuery({
    ...staffingRequirementsQuery(businessId, storeId),
    enabled: canEdit,
  });
  const { data: exceptions } = useQuery({
    ...staffingExceptionsQuery(businessId, storeId, range),
    enabled: canEdit,
  });
  const mutations = useShiftMutations(businessId, storeId, range);
  const { mutate: update } = mutations.update;
  const [target, setTarget] = useState<EditorTarget | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [viewMode, setViewMode] = useState<'calendar' | 'roster'>('calendar');
  const [generating, setGenerating] = useState(false);
  const [startedRunId, setStartedRunId] = useState<string | null>(null);
  const [summaryRunId, setSummaryRunId] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const { data: lastRuns } = useQuery({
    ...scheduleRunsQuery(businessId, storeId),
    enabled: canEdit,
  });
  const { data: memberships } = useMemberships();
  const memberId =
    memberships?.find((membership) => membership.business.id === businessId)?.memberId ?? null;

  const openShift = useCallback((shiftId: string) => {
    setTarget({ mode: 'edit', shiftId });
  }, []);
  const createShift = useCallback((memberId: string | null, date: string) => {
    setTarget({ mode: 'create', memberId, date });
  }, []);
  const closeEditor = useCallback(() => {
    setTarget(null);
  }, []);
  const moveShift = useCallback(
    (shift: Shift, patch: ShiftPatch) => {
      update({ shift, patch });
    },
    [update],
  );

  const staffing = useMemo<StaffingData | undefined>(
    () => (requirements && exceptions ? { requirements, exceptions } : undefined),
    [requirements, exceptions],
  );

  const view = viewQuery.data;
  const editable = canEdit && view?.canEdit === true;
  const activeRun = view?.activeRun && !isFinished(view.activeRun.status) ? view.activeRun : null;
  const progressRunId = startedRunId ?? activeRun?.id ?? null;
  const lastRun = lastRuns?.find((run) => run.summary !== null || run.errorCode !== null);
  const runFinished = useCallback(
    (run: ScheduleRun) => {
      setStartedRunId(null);
      setSummaryRunId(run.id);
      void queryClient.invalidateQueries({
        queryKey: scheduleRunsQuery(businessId, storeId).queryKey,
      });
    },
    [queryClient, businessId, storeId],
  );
  const drafts = useMemo(() => (view ? draftPlans(view) : []), [view]);
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <HistoryFilter
          range={range}
          today={today}
          isCurrent={isCurrent}
          onChange={onSearchChange}
        />
        {editable && (
          <div className="flex gap-2">
            {drafts.length > 0 && (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setPublishing(true);
                }}
              >
                <Send aria-hidden />
                {t('shifts:publish.action')}
              </Button>
            )}
            {lastRun && (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setSummaryRunId(lastRun.id);
                }}
              >
                {t('app:scheduler.lastGeneration')}
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              disabled={activeRun !== null}
              onClick={() => {
                setGenerating(true);
              }}
            >
              <Sparkles aria-hidden />
              {t('scheduler:generate.title')}
            </Button>
            <Button
              type="button"
              onClick={() => {
                createShift(null, today > range.from && today <= range.to ? today : range.from);
              }}
            >
              <Plus aria-hidden />
              {t('shifts:grid.addShift')}
            </Button>
          </div>
        )}
      </div>
      {activeRun && (
        <p role="status" className="rounded-md border p-3 text-sm">
          {t('scheduler:activeRun.banner')}
        </p>
      )}
      {editable && progressRunId && (
        <RunProgress
          businessId={businessId}
          storeId={storeId}
          runId={progressRunId}
          canCancel
          onFinished={runFinished}
        />
      )}
      {viewQuery.isError && (
        <div role="alert" className="flex items-center gap-3 text-sm">
          {t('app:shiftPlan.loadError')}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              void viewQuery.refetch();
            }}
          >
            {t('common:retry')}
          </Button>
        </div>
      )}
      {view && access.ready && (
        <>
          {editable && (
            <div
              role="group"
              aria-label={t('app:shiftPlan.calendar.view')}
              className="flex w-fit gap-1 rounded-md border p-0.5"
            >
              {(['calendar', 'roster'] as const).map((mode) => (
                <Button
                  key={mode}
                  type="button"
                  size="sm"
                  variant={viewMode === mode ? 'secondary' : 'ghost'}
                  aria-pressed={viewMode === mode}
                  onClick={() => {
                    setViewMode(mode);
                  }}
                >
                  {t(
                    mode === 'calendar'
                      ? 'app:shiftPlan.calendar.calendar'
                      : 'app:shiftPlan.calendar.roster',
                  )}
                </Button>
              ))}
            </div>
          )}
          {viewMode === 'roster' && editable ? (
            <PlanGrid
              view={view}
              country={business?.country}
              canEdit={editable}
              staffing={staffing}
              onOpenShift={openShift}
              onCreateShift={createShift}
              onMove={moveShift}
            />
          ) : (
            <PlanCalendar
              view={view}
              canEdit={editable && activeRun === null}
              memberId={memberId}
              onOpenShift={openShift}
              onCreateShift={createShift}
            />
          )}
          {editable && (
            <GenerateDialog
              businessId={businessId}
              storeId={storeId}
              open={generating}
              onClose={() => {
                setGenerating(false);
              }}
              onStarted={setStartedRunId}
            />
          )}
          {summaryRunId && (
            <RunSummaryLoader
              businessId={businessId}
              storeId={storeId}
              runId={summaryRunId}
              onClose={() => {
                setSummaryRunId(null);
              }}
            />
          )}
          {editable && (
            <PublishDialog
              businessId={businessId}
              storeId={storeId}
              plans={drafts}
              open={publishing}
              onClose={() => {
                setPublishing(false);
              }}
            />
          )}
          {editable && (
            <ShiftEditor
              target={target}
              view={view}
              country={business?.country}
              settings={settings}
              mutations={mutations}
              onClose={closeEditor}
            />
          )}
        </>
      )}
    </div>
  );
}
