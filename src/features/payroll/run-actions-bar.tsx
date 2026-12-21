import type { PayrollLineValue, PayrollRun } from '@kvnann/gastroflow-contracts';
import type { Locale } from '@kvnann/gastroflow-i18n';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { ExportButtons } from './export-buttons';
import { FinalizeDialog } from './finalize-dialog';
import { payrollErrorMessage } from './payroll-errors';
import { runActions } from './run-actions';
import { useCalculatePayroll } from './use-payroll-queries';

/** Calculate / recalculate / correction, finalize and the exports of the run in view. */
export function RunActionsBar({
  businessId,
  storeId,
  month,
  monthLocked,
  run,
  lines,
  canEdit,
  isOwner,
  locale,
  timeZone,
  onChanged,
}: {
  businessId: string;
  storeId: string;
  month: string;
  monthLocked: boolean;
  run: PayrollRun | null;
  lines: readonly PayrollLineValue[];
  canEdit: boolean;
  isOwner: boolean;
  locale: Locale;
  timeZone: string;
  /** A new run or a finalization replaced what was in view. */
  onChanged: () => void;
}) {
  const { t } = useTranslation('payroll');
  const calculate = useCalculatePayroll(businessId, storeId);
  const [error, setError] = useState<unknown>(null);
  const actions = runActions({ run, monthLocked, canEdit });
  const calculateRun = async (): Promise<void> => {
    setError(null);
    try {
      await calculate.mutateAsync(month);
      onChanged();
    } catch (caught) {
      setError(caught);
    }
  };
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {actions.calculate && (
          <Button
            type="button"
            variant={actions.calculate === 'recalculate' ? 'outline' : 'default'}
            disabled={calculate.isPending}
            onClick={() => {
              void calculateRun();
            }}
          >
            {t(`actions.${actions.calculate}`)}
          </Button>
        )}
        {actions.finalize && run && (
          <FinalizeDialog
            businessId={businessId}
            storeId={storeId}
            run={run}
            lines={lines}
            onDone={onChanged}
          />
        )}
      </div>
      {error !== null && (
        <p role="alert" className="text-sm text-destructive">
          {payrollErrorMessage(error, t, { locale, timeZone })}
        </p>
      )}
      {actions.exports && run && (
        <ExportButtons
          businessId={businessId}
          storeId={storeId}
          run={run}
          lines={lines}
          isOwner={isOwner}
        />
      )}
    </div>
  );
}
