import type { PayrollLineValue, PayrollRun } from '@kvnann/gastroflow-contracts';
import type { Locale } from '@kvnann/gastroflow-i18n';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { Fragment, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { formatCents } from '@/lib/money';
import { formatMinutesAsHours, formatSignedHours } from './format';
import { LineDetail } from './line-detail';
import { isSevereWarning } from './warning-text';

const sum = (values: readonly number[]): number => values.reduce((a, b) => a + b, 0);
const lineKey = (line: PayrollLineValue): string => `${line.memberId}:${line.storeId}`;

/** One row per worker and store; a row expands into items, credits and warnings. */
export function RunTable({
  lines,
  locale,
  totals,
}: {
  lines: readonly PayrollLineValue[];
  locale: Locale;
  /** Totals of the whole run (shown even while a filter hides rows). */
  totals?: PayrollRun['totals'];
}) {
  const { t } = useTranslation(['payroll', 'contracts', 'app']);
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const toggle = (key: string): void => {
    const next = new Set(open);
    if (!next.delete(key)) next.add(key);
    setOpen(next);
  };
  const th = 'p-2 font-medium';
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="text-muted-foreground">
          <tr>
            <th className={th}>
              <span className="sr-only">{t('app:payroll.col.details')}</span>
            </th>
            <th className={th}>{t('app:payroll.col.name')}</th>
            <th className={th}>{t('payroll:datev.personnelNumber')}</th>
            <th className={th}>{t('app:payroll.col.employment')}</th>
            <th className={th}>{t('payroll:columns.planned')}</th>
            <th className={th}>{t('payroll:columns.worked')}</th>
            <th className={th}>{t('payroll:columns.paid')}</th>
            <th className={th}>{t('payroll:columns.unplannedApproved')}</th>
            <th className={th}>{t('payroll:columns.unplannedPending')}</th>
            <th className={th}>{t('app:payroll.col.surchargeHours')}</th>
            <th className={th}>{t('payroll:columns.credits')}</th>
            <th className={th}>{t('payroll:columns.difference')}</th>
            <th className={th}>{t('payroll:columns.gross')}</th>
            <th className={th}>{t('payroll:columns.taxFree')}</th>
            <th className={th}>{t('app:payroll.col.warnings')}</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {lines.map((line) => {
            const key = lineKey(line);
            const expanded = open.has(key);
            const name = `${line.member.firstName} ${line.member.lastName}`;
            const warnings = line.warnings.length;
            const hasSevere = line.warnings.some((w) => isSevereWarning(w.code));
            return (
              <Fragment key={key}>
                <tr className="align-top">
                  <td className="p-2">
                    <button
                      type="button"
                      aria-expanded={expanded}
                      aria-label={t(
                        expanded ? 'app:payroll.hideDetails' : 'app:payroll.showDetails',
                        {
                          name,
                        },
                      )}
                      onClick={() => {
                        toggle(key);
                      }}
                    >
                      {expanded ? <ChevronDown aria-hidden /> : <ChevronRight aria-hidden />}
                    </button>
                  </td>
                  <td className="p-2 font-medium">
                    {name}
                    {!line.home && (
                      <span className="ml-2 rounded-full border px-2 py-0.5 text-xs font-normal">
                        {t('app:payroll.guest')}
                      </span>
                    )}
                  </td>
                  <td className="p-2">{line.member.personnelNumber ?? '–'}</td>
                  <td className="p-2">
                    {line.employmentType
                      ? t(`contracts:employmentTypes.${line.employmentType}`)
                      : '–'}
                    {line.payType && <> · {t(`contracts:payTypes.${line.payType}`)}</>}
                  </td>
                  <td className="p-2">{formatMinutesAsHours(line.plannedMinutes)}</td>
                  <td className="p-2">{formatMinutesAsHours(line.workedMinutes)}</td>
                  <td className="p-2" data-col="paid">
                    {formatMinutesAsHours(line.paidMinutes)}
                  </td>
                  <td className="p-2">{formatMinutesAsHours(line.approvedUnplannedMinutes)}</td>
                  <td className="p-2">{formatMinutesAsHours(line.pendingUnplannedMinutes)}</td>
                  <td className="p-2">
                    {formatMinutesAsHours(sum(Object.values(line.surchargeMinutes)))}
                  </td>
                  <td className="p-2">
                    {formatMinutesAsHours(sum(Object.values(line.creditMinutes)))}
                  </td>
                  <td className="p-2">
                    {line.home ? formatSignedHours(line.differenceMinutes) : '–'}
                  </td>
                  <td className="p-2 font-medium">{formatCents(line.grossCents, locale)}</td>
                  <td className="p-2 text-muted-foreground">
                    {formatCents(line.taxFreeCents, locale)}
                  </td>
                  <td className="p-2">
                    {warnings > 0 ? (
                      <span
                        className={`rounded-full border px-2 py-0.5 text-xs ${hasSevere ? 'border-destructive font-medium text-destructive' : ''}`}
                      >
                        {t('app:payroll.warningCount', { count: warnings })}
                      </span>
                    ) : (
                      '–'
                    )}
                  </td>
                </tr>
                {expanded && (
                  <tr>
                    <td colSpan={15} className="bg-muted/40">
                      <LineDetail line={line} locale={locale} />
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
        {totals && (
          <tfoot className="font-medium">
            <tr>
              <td colSpan={6} className="p-2">
                {t('app:payroll.col.totals')}
              </td>
              <td className="p-2">{formatMinutesAsHours(totals.paidMinutes)}</td>
              <td colSpan={3} />
              <td className="p-2">{formatMinutesAsHours(totals.creditMinutes)}</td>
              <td />
              <td className="p-2">{formatCents(totals.grossCents, locale)}</td>
              <td className="p-2">{formatCents(totals.taxFreeCents, locale)}</td>
              <td />
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}
