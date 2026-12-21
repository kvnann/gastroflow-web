import type { PayrollLineValue, PayrollRun } from '@kvnann/gastroflow-contracts';
import { resolveLocale } from '@kvnann/gastroflow-i18n';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ApiError } from '@kvnann/gastroflow-contracts';
import { formatCents } from '@/lib/money';
import { payrollErrorMessage } from './payroll-errors';
import { useCalculatePayroll, useFinalizePayrollRun } from './use-payroll-queries';
import { isSevereWarning } from './warning-text';

function warningCounts(lines: readonly PayrollLineValue[]): [string, number][] {
  const counts = new Map<string, number>();
  for (const line of lines)
    for (const warning of line.warnings)
      counts.set(warning.code, (counts.get(warning.code) ?? 0) + 1);
  return [...counts.entries()].sort(
    ([a], [b]) => Number(isSevereWarning(b)) - Number(isSevereWarning(a)),
  );
}

/**
 * Finalizing freezes the run: shows what is frozen and asks for the warnings to be reviewed. The
 * state is keyed by run and version, so a new calculation starts with an unticked check box.
 */
export function FinalizeDialog(props: Props) {
  return <Dialogue key={`${props.run.id}:${String(props.run.version)}`} {...props} />;
}

interface Props {
  businessId: string;
  storeId: string;
  run: PayrollRun;
  lines: readonly PayrollLineValue[];
  onDone: () => void;
  /** Shown when the store has no surcharge rules (a link to the Surcharges tab). */
  surchargesNotice?: ReactNode;
}

function Dialogue({ businessId, storeId, run, lines, onDone, surchargesNotice }: Props) {
  const { t, i18n } = useTranslation(['payroll', 'app', 'common']);
  const locale = resolveLocale(i18n.language);
  const finalize = useFinalizePayrollRun(businessId, storeId);
  const calculate = useCalculatePayroll(businessId, storeId);
  const [open, setOpen] = useState(false);
  const [checked, setChecked] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const counts = warningCounts(lines);
  // The run's own count is the contract's truth; the lines only break it down by code.
  const needsCheck = run.warningCount > 0;
  const listed = counts.reduce((sum, [, count]) => sum + count, 0);
  const unlisted = Math.max(0, run.warningCount - listed);
  const changed = error instanceof ApiError && error.code === 'PAYROLL_INPUTS_CHANGED';

  const reset = (next: boolean): void => {
    setOpen(next);
    setChecked(false);
    setError(null);
  };
  const submit = async (): Promise<void> => {
    setError(null);
    try {
      await finalize.mutateAsync({ runId: run.id, version: run.version });
      reset(false);
      onDone();
    } catch (caught) {
      setError(caught);
    }
  };
  const recalculate = async (): Promise<void> => {
    try {
      await calculate.mutateAsync(run.month);
      reset(false);
      onDone();
    } catch (caught) {
      setError(caught);
    }
  };

  return (
    <>
      <Button
        type="button"
        onClick={() => {
          reset(true);
        }}
      >
        {t('payroll:actions.finalize')}
      </Button>
      <Dialog open={open} onOpenChange={reset}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('app:payroll.finalize.title')}</DialogTitle>
            <DialogDescription>{t('payroll:finalizeConfirm')}</DialogDescription>
          </DialogHeader>
          <div className="grid gap-2 text-sm">
            <p>{t('app:payroll.finalize.lines', { count: run.lineCount })}</p>
            <p className="font-medium">
              {t('app:payroll.finalize.gross', {
                amount: formatCents(run.totals.grossCents, locale),
              })}
            </p>
            {!run.surchargeRulesSet && (
              <p role="note" className="rounded-md border p-2">
                {t('app:payroll.noRulesNotice')} {surchargesNotice}
              </p>
            )}
            {needsCheck && (
              <>
                <h3 className="font-medium">{t('app:payroll.finalize.warningsHeading')}</h3>
                <ul>
                  {counts.map(([code, count]) => (
                    <li
                      key={code}
                      className={isSevereWarning(code) ? 'font-medium text-destructive' : undefined}
                    >
                      {t(`app:payroll.warningCodes.${code}`)}: {count}
                    </li>
                  ))}
                  {unlisted > 0 && (
                    <li>{t('app:payroll.finalize.moreWarnings', { count: unlisted })}</li>
                  )}
                </ul>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(event) => {
                      setChecked(event.target.checked);
                    }}
                  />
                  {t('app:payroll.finalize.checked')}
                </label>
              </>
            )}
            {error !== null && (
              <p role="alert" className="text-destructive">
                {payrollErrorMessage(error, t)}
              </p>
            )}
          </div>
          <DialogFooter>
            {changed && (
              <Button
                type="button"
                variant="outline"
                disabled={calculate.isPending}
                onClick={() => {
                  void recalculate();
                }}
              >
                {t('payroll:actions.recalculate')}
              </Button>
            )}
            <Button
              type="button"
              disabled={(needsCheck && !checked) || finalize.isPending}
              onClick={() => {
                void submit();
              }}
            >
              {t('app:payroll.finalize.confirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
