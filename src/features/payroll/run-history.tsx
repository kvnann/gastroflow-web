import type { PayrollRun } from '@kvnann/gastroflow-contracts';
import type { Locale } from '@kvnann/gastroflow-i18n';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { formatDateTime } from '@/features/time-tracking/format';

/** Superseded runs of the month: read-only history. */
export function RunHistory({
  runs,
  locale,
  timeZone,
  onOpen,
}: {
  runs: readonly PayrollRun[];
  locale: Locale;
  timeZone: string;
  onOpen: (runId: string) => void;
}) {
  const { t } = useTranslation(['payroll', 'app']);
  const history = runs.filter((run) => run.status === 'superseded');
  if (history.length === 0) return null;
  return (
    <section aria-label={t('app:payroll.historyTitle')} className="grid gap-2">
      <h2 className="font-medium">{t('app:payroll.historyTitle')}</h2>
      <ul className="grid gap-1 text-sm">
        {history.map((run) => (
          <li key={run.id} className="flex flex-wrap items-center gap-3">
            <span>{t(`payroll:status.${run.status}`)}</span>
            <span>
              {run.finalizedAt && run.finalizedBy
                ? t('app:payroll.finalizedInfo', {
                    date: formatDateTime(run.finalizedAt, locale, timeZone),
                    name: run.finalizedBy.name,
                  })
                : t('app:payroll.runInfo', {
                    status: t(`payroll:status.${run.status}`),
                    date: formatDateTime(run.calculatedAt, locale, timeZone),
                    name: run.calculatedBy.name,
                  })}
            </span>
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
          </li>
        ))}
      </ul>
    </section>
  );
}
