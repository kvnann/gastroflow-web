import type { PayrollLineValue, PayrollRun } from '@kvnann/gastroflow-contracts';
import type { Locale } from '@kvnann/gastroflow-i18n';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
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
  const { t } = useTranslation(['payroll', 'app', 'common']);
  const calculate = useCalculatePayroll(businessId, storeId);
  const [error, setError] = useState<unknown>(null);
  const [confirmCorrection, setConfirmCorrection] = useState(false);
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
              // A correction run supersedes a valid run once finalized: ask when nothing is stale.
              if (actions.calculate === 'correction' && run && !run.stale)
                setConfirmCorrection(true);
              else void calculateRun();
            }}
          >
            {t(`payroll:actions.${actions.calculate}`)}
          </Button>
        )}
        {actions.finalize && run && (
          <FinalizeDialog
            businessId={businessId}
            storeId={storeId}
            run={run}
            lines={lines}
            onDone={onChanged}
            surchargesNotice={
              <Link
                to="/b/$businessId/s/$storeId/payroll/surcharges"
                params={{ businessId, storeId }}
                className="underline"
              >
                {t('app:payroll.surcharges')}
              </Link>
            }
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
          canCreate={actions.createExports}
        />
      )}
      <Dialog open={confirmCorrection} onOpenChange={setConfirmCorrection}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('payroll:actions.correction')}</DialogTitle>
            <DialogDescription>{t('app:payroll.correctionConfirm')}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setConfirmCorrection(false);
              }}
            >
              {t('common:cancel')}
            </Button>
            <Button
              type="button"
              onClick={() => {
                setConfirmCorrection(false);
                void calculateRun();
              }}
            >
              {t('payroll:actions.correction')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
