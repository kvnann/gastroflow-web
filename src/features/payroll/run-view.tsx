import { monthOf, payrollWarningCodes, todayIn } from '@kvnann/gastroflow-domain';
import { resolveLocale } from '@kvnann/gastroflow-i18n';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { useAccess } from '@/features/access/use-access';
import { shiftMonth } from '@/features/absences/month';
import { storeQuery } from '@/features/stores/use-store-queries';
import { formatDateTime } from '@/features/time-tracking/format';
import { MonthNav } from '@/features/time-tracking/month-nav';
import { selectClass } from '@/features/time-tracking/time-errors';
import { MonthLockNotice } from './month-lock-notice';
import { RunActionsBar } from './run-actions-bar';
import { RunHistory } from './run-history';
import { RunTable } from './run-table';
import { StaleBanner } from './stale-banner';
import { payrollSearch, type PayrollSearch, type PayrollWarningCode } from './search';
import { usePayrollRun, usePayrollRuns } from './use-payroll-queries';
import { filterLines } from './warning-filter';

/** The payroll runs of one store and month. */
export function RunView({
  businessId,
  storeId,
  search,
  onSearch,
}: {
  businessId: string;
  storeId: string;
  search: PayrollSearch;
  onSearch: (next: PayrollSearch) => void;
}) {
  const { t, i18n } = useTranslation(['payroll', 'app', 'common']);
  const locale = resolveLocale(i18n.language);
  const { data: store } = useQuery(storeQuery(businessId, storeId));
  // The first month that can be locked: the one before the store's current month.
  const month = search.month ?? (store ? shiftMonth(monthOf(todayIn(store.timezone)), -1) : null);
  const access = useAccess();
  const runs = usePayrollRuns(businessId, storeId, month);
  const list = runs.data;
  const current = list?.runs.find((run) => run.status !== 'superseded');
  const selectedId = search.run ?? current?.id ?? null;
  const detail = usePayrollRun(businessId, storeId, selectedId);
  if (!store || month === null) {
    return <p className="text-muted-foreground">{t('common:loading')}</p>;
  }
  const run = detail.data;
  const filter = search.warning ?? null;
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center gap-4">
        <MonthNav
          month={month}
          onChange={(next) => {
            // Another month: a historic run or filter of this one no longer applies.
            onSearch({ month: next });
          }}
        />
        {list && (
          <span className="text-sm text-muted-foreground">
            {t(list.monthLocked ? 'app:payroll.monthLocked' : 'app:payroll.monthOpen')}
          </span>
        )}
      </div>
      {(runs.isError || detail.isError) && <p role="alert">{t('app:payroll.loadError')}</p>}
      {list && !list.monthLocked && (
        <MonthLockNotice month={month} timeZone={store.timezone} lockDueAt={null} />
      )}
      {list && list.monthLocked && !selectedId && (
        <p className="text-muted-foreground">{t('app:payroll.noRun')}</p>
      )}
      {run && (
        <p className="text-sm text-muted-foreground">
          {t('app:payroll.runInfo', {
            status: t(`payroll:status.${run.status}`),
            date: formatDateTime(run.calculatedAt, locale, store.timezone),
            name: run.calculatedBy.name,
          })}
          {run.finalizedAt && run.finalizedBy && (
            <>
              {' · '}
              {t('app:payroll.finalizedInfo', {
                date: formatDateTime(run.finalizedAt, locale, store.timezone),
                name: run.finalizedBy.name,
              })}
            </>
          )}
        </p>
      )}
      {run?.status === 'superseded' && (
        <p role="status" className="flex flex-wrap items-center gap-3 text-sm">
          {t('app:payroll.historyReadOnly')}
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              onSearch({ month });
            }}
          >
            {t('app:payroll.backToCurrent')}
          </Button>
        </p>
      )}
      {run && <StaleBanner run={run} />}
      {list && (selectedId === null || run) && (
        <RunActionsBar
          businessId={businessId}
          storeId={storeId}
          month={month}
          monthLocked={list.monthLocked}
          run={run ?? null}
          lines={run?.lines ?? []}
          canEdit={access.ready && access.can('payroll', 'edit')}
          isOwner={access.isOwner}
          locale={locale}
          timeZone={store.timezone}
          onChanged={() => {
            // A new run or a finalization replaces the run in view.
            if (search.run) onSearch({ month });
          }}
        />
      )}
      {run && (
        <>
          <label className="grid max-w-xs gap-1 text-sm">
            {t('app:payroll.filter.label')}
            <select
              className={selectClass}
              value={filter ?? ''}
              onChange={(event) => {
                // An empty value is not a code, so payrollSearch drops it.
                onSearch(payrollSearch({ ...search, warning: event.target.value }));
              }}
            >
              <option value="">{t('app:payroll.filter.all')}</option>
              <option value="any">{t('app:payroll.filter.any')}</option>
              {payrollWarningCodes.map((code: PayrollWarningCode) => (
                <option key={code} value={code}>
                  {t(`app:payroll.warningCodes.${code}`)}
                </option>
              ))}
            </select>
          </label>
          {run.lines.length === 0 ? (
            <p className="text-muted-foreground">{t('app:payroll.noLines')}</p>
          ) : (
            <RunTable lines={filterLines(run.lines, filter)} locale={locale} totals={run.totals} />
          )}
        </>
      )}
      {list && (
        <RunHistory
          runs={list.runs}
          locale={locale}
          timeZone={store.timezone}
          onOpen={(runId) => {
            onSearch({ month, run: runId });
          }}
        />
      )}
    </div>
  );
}
