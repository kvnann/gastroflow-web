import type { ScheduleRun } from '@kvnann/gastroflow-contracts';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { errorMessage } from '@/features/auth/auth-errors';
import { isFinished } from './run-lock';
import { scheduleRunQuery, useScheduleRunWrites } from './use-schedule-runs';

/**
 * Phase and percent of a running generation, from realtime events with a poll as fallback.
 * `onFinished` fires once when the run it watched leaves queued or running.
 */
export function RunProgress({
  businessId,
  storeId,
  runId,
  canCancel,
  onFinished,
}: {
  businessId: string;
  storeId: string;
  runId: string;
  canCancel: boolean;
  onFinished: (run: ScheduleRun) => void;
}) {
  const { t } = useTranslation(['scheduler', 'app']);
  const { data: run } = useQuery(scheduleRunQuery(businessId, storeId, runId));
  const { cancel } = useScheduleRunWrites(businessId, storeId);
  const watching = useRef<string | null>(null);

  useEffect(() => {
    if (!run) return;
    if (!isFinished(run.status)) {
      watching.current = run.id;
    } else if (watching.current === run.id) {
      watching.current = null;
      onFinished(run);
    }
  }, [run, onFinished]);

  if (!run || isFinished(run.status)) return null;
  const percent = run.progress?.percent ?? 0;
  return (
    <div role="status" className="grid gap-2 rounded-md border p-3 text-sm">
      <p className="font-medium">
        {t(`scheduler:status.${run.status}`)}
        {run.progress && ` · ${t(`scheduler:phases.${run.progress.phase}`)}`}
      </p>
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-label={t('scheduler:generate.title')}
        className="h-2 overflow-hidden rounded bg-muted"
      >
        <div
          className="h-full bg-primary transition-all"
          style={{ width: `${String(percent)}%` }}
        />
      </div>
      <p className="text-muted-foreground">{t('scheduler:progress.percent', { percent })}</p>
      {cancel.error && <p role="alert">{errorMessage(t, cancel.error)}</p>}
      {canCancel && (
        <div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={cancel.isPending}
            onClick={() => {
              cancel.mutate(run.id);
            }}
          >
            {t('app:scheduler.cancel')}
          </Button>
        </div>
      )}
    </div>
  );
}
