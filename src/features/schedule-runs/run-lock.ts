import type { ScheduleRunStatus } from '@kvnann/gastroflow-contracts';

export interface ActiveRun {
  status: ScheduleRunStatus;
  from: string;
  to: string;
}

export const finishedStatuses: readonly ScheduleRunStatus[] = [
  'succeeded',
  'failed',
  'cancelled',
  'expired',
];

export function isFinished(status: ScheduleRunStatus): boolean {
  return finishedStatuses.includes(status);
}

/** True while a queued or running generation covers the date; the server refuses writes there. */
export function isLockedByRun(date: string, activeRun: ActiveRun | null | undefined): boolean {
  return (
    !!activeRun && !isFinished(activeRun.status) && date >= activeRun.from && date <= activeRun.to
  );
}
