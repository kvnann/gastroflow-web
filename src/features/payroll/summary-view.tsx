import { monthOf, todayIn } from '@kvnann/gastroflow-domain';
import { resolveLocale } from '@kvnann/gastroflow-i18n';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { shiftMonth } from '@/features/absences/month';
import { storeQuery } from '@/features/stores/use-store-queries';
import { MonthNav } from '@/features/time-tracking/month-nav';
import { formatCents } from '@/lib/money';
import { formatMinutesAsHours } from './format';
import { usePayrollSummary } from './use-payroll-queries';
import { isSevereWarning, sortWarnings, warningText } from './warning-text';

/** Owners: every member's gross per store and in total, and which stores have a run. */
export function SummaryView({
  businessId,
  storeId,
  month: requested,
  onMonthChange,
}: {
  businessId: string;
  storeId: string;
  month: string | undefined;
  onMonthChange: (month: string) => void;
}) {
  const { t, i18n } = useTranslation(['payroll', 'app', 'common']);
  const locale = resolveLocale(i18n.language);
  const { data: store } = useQuery(storeQuery(businessId, storeId));
  const month = requested ?? (store ? shiftMonth(monthOf(todayIn(store.timezone)), -1) : null);
  const summary = usePayrollSummary(businessId, month);
  if (month === null) return <p className="text-muted-foreground">{t('common:loading')}</p>;
  const data = summary.data;
  const storeName = (id: string): string =>
    data?.stores.find((s) => s.storeId === id)?.storeName ?? '';
  return (
    <div className="grid gap-4">
      <h2 className="font-medium">{t('app:payroll.summaryTitle')}</h2>
      <MonthNav month={month} onChange={onMonthChange} />
      {summary.isError && <p role="alert">{t('app:payroll.loadError')}</p>}
      {data && (
        <>
          <ul className="grid gap-1 text-sm">
            {data.stores.map((entry) => (
              <li key={entry.storeId}>
                {t('app:payroll.storeStatus', {
                  store: entry.storeName,
                  status: entry.status
                    ? t(`payroll:status.${entry.status}`)
                    : t('app:payroll.noRunStore'),
                })}
              </li>
            ))}
          </ul>
          {data.members.length === 0 ? (
            <p className="text-muted-foreground">{t('app:payroll.summaryEmpty')}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-muted-foreground">
                  <tr>
                    <th className="p-2 font-medium">{t('app:payroll.summaryCols.member')}</th>
                    <th className="p-2 font-medium">{t('app:payroll.summaryCols.total')}</th>
                    <th className="p-2 font-medium">{t('app:payroll.summaryCols.paid')}</th>
                    <th className="p-2 font-medium">{t('app:payroll.summaryCols.credited')}</th>
                    <th className="p-2 font-medium">{t('app:payroll.summaryCols.warnings')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {data.members.map((member) => (
                    <tr key={member.memberId} className="align-top">
                      <td className="p-2 font-medium">
                        {member.member.firstName} {member.member.lastName}
                      </td>
                      <td className="p-2">
                        <span className="font-medium">
                          {formatCents(member.grossCents, locale)}
                        </span>
                        <ul className="text-muted-foreground">
                          {member.storeGross.map((part) => (
                            <li key={part.storeId}>
                              {storeName(part.storeId)} {formatCents(part.grossCents, locale)}
                            </li>
                          ))}
                        </ul>
                      </td>
                      <td className="p-2">{formatMinutesAsHours(member.paidMinutes)}</td>
                      <td className="p-2">{formatMinutesAsHours(member.creditMinutes)}</td>
                      <td className="p-2">
                        <ul className="grid gap-1">
                          {sortWarnings(member.warnings).map((warning, index) => (
                            <li
                              key={`${warning.code}-${String(index)}`}
                              className={
                                isSevereWarning(warning.code)
                                  ? 'font-medium text-destructive'
                                  : undefined
                              }
                            >
                              {warningText(t, warning, locale, storeName)}
                            </li>
                          ))}
                        </ul>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="font-medium">
                  <tr>
                    <td className="p-2">{t('app:payroll.col.totals')}</td>
                    <td className="p-2">{formatCents(data.totals.grossCents, locale)}</td>
                    <td className="p-2">{formatMinutesAsHours(data.totals.paidMinutes)}</td>
                    <td className="p-2">{formatMinutesAsHours(data.totals.creditMinutes)}</td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
