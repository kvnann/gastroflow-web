import type { ScheduleRun } from '@kvnann/gastroflow-contracts';
import { resolveLocale } from '@kvnann/gastroflow-i18n';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { formatDay } from '@/features/shifts/plan-format';
import { formatMinutesAsHours } from '@/lib/time-format';
import { cn } from '@/lib/utils';
import { coveragePercent } from './coverage-format';

/** The outcome of a finished run: coverage, unfilled slots and hours per worker against the target. */
export function RunSummary({
  run,
  open,
  onClose,
}: {
  run: ScheduleRun;
  open: boolean;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation(['scheduler', 'app', 'common']);
  const locale = resolveLocale(i18n.language);
  const summary = run.summary;
  const unfilledByDate = new Map<string, NonNullable<typeof summary>['unfilled']>();
  for (const slot of summary?.unfilled ?? [])
    unfilledByDate.set(slot.date, [...(unfilledByDate.get(slot.date) ?? []), slot]);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{t('scheduler:result.title')}</DialogTitle>
        </DialogHeader>
        {run.status === 'failed' || !summary ? (
          <p role="alert" className="text-sm text-destructive">
            {run.errorCode
              ? t(`scheduler:errors.${run.errorCode}`)
              : t(`scheduler:status.${run.status}`)}
          </p>
        ) : (
          <div className="grid gap-4 text-sm">
            <p className="text-lg font-semibold">
              {t('scheduler:result.coverage', {
                percent: coveragePercent(summary.coveragePermille, locale),
              })}
            </p>
            <dl className="grid grid-cols-2 gap-x-6 gap-y-1 sm:grid-cols-3">
              <div>
                <dt className="text-muted-foreground">{t('app:scheduler.shiftCount')}</dt>
                <dd>{summary.shiftCount}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">{t('scheduler:result.openShifts')}</dt>
                <dd>{summary.openShiftCount}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">{t('scheduler:result.nonResponders')}</dt>
                <dd>{summary.nonResponderCount}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">{t('scheduler:result.pendingAbsences')}</dt>
                <dd>{summary.pendingAbsenceCount}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">
                  {t('scheduler:result.droppedAssignments')}
                </dt>
                <dd>{summary.droppedAssignments}</dd>
              </div>
            </dl>
            {summary.droppedAssignments > 0 && (
              <p className="text-muted-foreground">{t('app:scheduler.droppedExplanation')}</p>
            )}
            {unfilledByDate.size > 0 && (
              <section aria-labelledby="run-unfilled" className="grid gap-1">
                <h3 id="run-unfilled" className="font-semibold">
                  {t('scheduler:result.unfilled')}
                </h3>
                <ul className="grid gap-1">
                  {[...unfilledByDate.entries()].map(([date, slots]) => (
                    <li key={date}>
                      <span className="font-medium">{formatDay(date, locale)}</span>:{' '}
                      {slots
                        .map(
                          (slot) =>
                            `${slot.startTime}–${slot.endTime} (${t('scheduler:result.missing', { count: slot.missing })})`,
                        )
                        .join(', ')}
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <section aria-labelledby="run-hours" className="grid gap-1">
              <h3 id="run-hours" className="font-semibold">
                {t('scheduler:result.hoursTable')}
              </h3>
              <table className="w-full">
                <thead>
                  <tr className="border-b text-left">
                    <th className="py-1 pr-3 font-medium">{t('scheduler:result.worker')}</th>
                    <th className="py-1 pr-3 font-medium">{t('scheduler:result.planned')}</th>
                    <th className="py-1 pr-3 font-medium">{t('scheduler:result.target')}</th>
                    <th className="py-1 font-medium">{t('scheduler:result.max')}</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.workers.map((worker) => {
                    const over =
                      worker.maxMinutes !== null && worker.plannedMinutes > worker.maxMinutes;
                    const under = worker.plannedMinutes < worker.targetMinutes;
                    return (
                      <tr
                        key={worker.memberId}
                        data-deviation={over ? 'over' : under ? 'under' : undefined}
                        className="border-b"
                      >
                        <td className="py-1 pr-3">
                          {worker.firstName} {worker.lastName}
                        </td>
                        <td
                          className={cn(
                            'py-1 pr-3',
                            over && 'font-semibold text-destructive',
                            under && 'font-semibold text-amber-700 dark:text-amber-400',
                          )}
                        >
                          {formatMinutesAsHours(worker.plannedMinutes, locale)}
                        </td>
                        <td className="py-1 pr-3">
                          {formatMinutesAsHours(worker.targetMinutes, locale)}
                        </td>
                        <td className="py-1">
                          {worker.maxMinutes === null
                            ? '–'
                            : formatMinutesAsHours(worker.maxMinutes, locale)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </section>
          </div>
        )}
        <DialogFooter>
          <Button type="button" onClick={onClose}>
            {t('common:close')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
