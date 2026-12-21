import type { PayrollRun } from '@kvnann/gastroflow-contracts';

export interface RunActions {
  calculate: 'calculate' | 'recalculate' | 'correction' | null;
  finalize: boolean;
  /** Existing exports can be downloaded (`payroll: view`). */
  exports: boolean;
  /** New exports can be created (`payroll: edit`); view-only users get existing ones only. */
  createExports: boolean;
}

const none: RunActions = { calculate: null, finalize: false, exports: false, createExports: false };

/**
 * Which buttons a run page offers. Only hides controls: the API refuses everything else (a stale
 * finalized run is corrected with a new run, never changed).
 */
export function runActions(input: {
  run: Pick<PayrollRun, 'status'> | null;
  monthLocked: boolean;
  canEdit: boolean;
}): RunActions {
  const { run, monthLocked, canEdit } = input;
  if (!monthLocked) return none;
  if (run === null) return canEdit ? { ...none, calculate: 'calculate' } : none;
  switch (run.status) {
    case 'draft':
      return canEdit ? { ...none, calculate: 'recalculate', finalize: true } : none;
    case 'finalized':
    case 'exported':
      return {
        calculate: canEdit ? 'correction' : null,
        finalize: false,
        exports: true,
        createExports: canEdit,
      };
    default:
      return none;
  }
}
