import type { PayrollRun } from '@kvnann/gastroflow-contracts';
import type { Locale } from '@kvnann/gastroflow-i18n';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { formatDateTime } from '@/features/time-tracking/format';
import { ExportButtons } from './export-buttons';
import { usePayrollRun } from './use-payroll-queries';

/** The finalized run that is still valid while its correction is only a draft; keeps its exports. */
export function ValidRunAside({
  businessId,
  storeId,
  run,
  locale,
  timeZone,
  canCreate,
  isOwner,
  onOpen,
}: {
  businessId: string;
  storeId: string;
  run: PayrollRun;
  locale: Locale;
  timeZone: string;
  canCreate: boolean;
  isOwner: boolean;
  onOpen: (runId: string) => void;
}) {
  const { t } = useTranslation(['payroll', 'app']);
  const detail = usePayrollRun(businessId, storeId, run.id);
  return (
    <section
      aria-label={t('app:payroll.validRun.title')}
      className="grid gap-2 rounded-md border p-3"
    >
      <h2 className="font-medium">{t('app:payroll.validRun.title')}</h2>
      <p className="text-sm text-muted-foreground">
        {t('app:payroll.validRun.body', {
          status: t(`payroll:status.${run.status}`),
          date: formatDateTime(run.finalizedAt ?? run.calculatedAt, locale, timeZone),
        })}
      </p>
      <div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => {
            onOpen(run.id);
          }}
        >
          {t('app:payroll.historyOpen')}
        </Button>
      </div>
      <ExportButtons
        businessId={businessId}
        storeId={storeId}
        run={run}
        lines={detail.data?.lines ?? []}
        isOwner={isOwner}
        canCreate={canCreate}
      />
    </section>
  );
}
