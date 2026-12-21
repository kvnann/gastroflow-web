import type { PayrollRun } from '@kvnann/gastroflow-contracts';
import { useTranslation } from 'react-i18next';

/** A run whose inputs changed since it was calculated; a finalized run is corrected, not edited. */
export function StaleBanner({ run }: { run: Pick<PayrollRun, 'stale' | 'status'> }) {
  const { t } = useTranslation('app');
  if (!run.stale || run.status === 'superseded') return null;
  const corrected = run.status === 'finalized' || run.status === 'exported';
  return (
    <div
      role="status"
      className="rounded-md border border-amber-500 bg-amber-50 p-3 text-sm text-amber-950 dark:bg-amber-950/30 dark:text-amber-100"
    >
      <p className="font-medium">{t('payroll.stale.title')}</p>
      <p>{t('payroll.stale.body')}</p>
      {corrected && <p>{t('payroll.stale.active')}</p>}
    </div>
  );
}
