import {
  ApiError,
  payrollPersonnelNumberMissingDetailsSchema,
  type PayrollExportFormat,
  type PayrollLineValue,
  type PayrollRun,
} from '@kvnann/gastroflow-contracts';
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
import { payrollErrorMessage } from './payroll-errors';
import { useExportDownload, usePayrollSettings } from './use-payroll-queries';

const formats: readonly PayrollExportFormat[] = ['csv', 'pdf', 'datev'];

/** CSV, PDF and DATEV downloads of a finalized run; DATEV waits for confirmed payroll settings. */
export function ExportButtons({
  businessId,
  storeId,
  run,
  lines,
  isOwner,
}: {
  businessId: string;
  storeId: string;
  run: PayrollRun;
  lines: readonly PayrollLineValue[];
  isOwner: boolean;
}) {
  const { t } = useTranslation(['payroll', 'app']);
  const settings = usePayrollSettings(businessId);
  const download = useExportDownload(businessId, storeId);
  const [confirming, setConfirming] = useState<PayrollExportFormat | null>(null);
  const [error, setError] = useState<unknown>(null);
  const saved = settings.data;
  const configured =
    saved?.confirmedAt != null &&
    typeof saved.datevConsultantNumber === 'number' &&
    typeof saved.datevClientNumber === 'number';

  const start = async (format: PayrollExportFormat): Promise<void> => {
    setConfirming(null);
    setError(null);
    try {
      await download.mutateAsync({ runId: run.id, format });
    } catch (caught) {
      setError(caught);
    }
  };
  const missing = (): string | null => {
    if (!(error instanceof ApiError) || error.code !== 'PAYROLL_PERSONNEL_NUMBER_MISSING') {
      return null;
    }
    const details = payrollPersonnelNumberMissingDetailsSchema.safeParse(error.details);
    if (!details.success) return null;
    const names = details.data.memberIds.map((id) => {
      const member = lines.find((line) => line.memberId === id)?.member;
      return member ? `${member.firstName} ${member.lastName}` : id;
    });
    return t('app:payroll.exports.missingNumbers', { names: names.join(', ') });
  };
  const settingsLink = isOwner && (
    <Link
      to="/b/$businessId/payroll-settings"
      params={{ businessId }}
      className="text-sm underline"
    >
      {t('app:payroll.exports.toSettings')}
    </Link>
  );
  const missingText = missing();
  const needsSettings =
    missingText !== null || (error instanceof ApiError && error.code.startsWith('PAYROLL_DATEV'));

  return (
    <section aria-label={t('app:payroll.exports.title')} className="grid gap-2">
      <div className="flex flex-wrap items-center gap-2">
        {formats.map((format) => (
          <Button
            key={format}
            type="button"
            variant="outline"
            disabled={download.isPending || (format === 'datev' && !configured)}
            onClick={() => {
              if (run.stale) setConfirming(format);
              else void start(format);
            }}
          >
            {t('app:payroll.exports.download', { format: t(`payroll:formats.${format}`) })}
          </Button>
        ))}
        {!configured && settings.isSuccess && (
          <span className="text-sm text-muted-foreground">
            {t('app:payroll.exports.datevDisabled')}
          </span>
        )}
        {!configured && settingsLink}
      </div>
      <p className="max-w-prose text-sm text-muted-foreground">{t('payroll:datev.notice')}</p>
      {error !== null && (
        <div role="alert" className="grid gap-1 text-sm text-destructive">
          <p>{payrollErrorMessage(error, t)}</p>
          {missingText && <p>{missingText}</p>}
          {needsSettings && settingsLink}
        </div>
      )}
      <Dialog
        open={confirming !== null}
        onOpenChange={(open) => {
          if (!open) setConfirming(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('app:payroll.stale.title')}</DialogTitle>
            <DialogDescription>{t('app:payroll.exports.staleWarning')}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              onClick={() => {
                if (confirming) void start(confirming);
              }}
            >
              {t('app:payroll.exports.staleConfirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
