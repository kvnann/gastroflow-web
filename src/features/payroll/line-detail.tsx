import type { PayrollItemValue, PayrollLineValue } from '@kvnann/gastroflow-contracts';
import type { Locale } from '@kvnann/gastroflow-i18n';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { formatCents } from '@/lib/money';
import { formatFullDate } from '@/features/time-tracking/format';
import { formatBasisPoints, formatMinutesAsHours } from './format';
import { WarningList } from './warning-list';

function itemLabel(t: TFunction, item: PayrollItemValue, locale: Locale): string {
  if (item.component !== 'surcharge') return t(`payroll:components.${item.component}`);
  // `surcharge:<kind>:<basis points>`; the key carries the kind, the item the percentage.
  const kind = item.componentKey.split(':')[1] ?? '';
  const label = t(`payroll:surchargeKinds.${kind}`, {
    defaultValue: t('payroll:components.surcharge'),
  });
  return item.basisPoints === null
    ? label
    : `${label} ${formatBasisPoints(item.basisPoints, locale)}`;
}

const creditKinds = ['vacation', 'sick', 'holiday', 'other_paid'] as const;

/** The expanded row of a line: items, credits with dates and sources, warnings. */
export function LineDetail({ line, locale }: { line: PayrollLineValue; locale: Locale }) {
  const { t } = useTranslation(['payroll', 'app']);
  return (
    <div className="grid gap-4 p-3">
      <section aria-label={t('app:payroll.items.title')}>
        <table className="w-full text-left text-sm">
          <thead className="text-muted-foreground">
            <tr>
              <th className="p-1 font-medium">{t('app:payroll.items.component')}</th>
              <th className="p-1 font-medium">{t('app:payroll.items.minutes')}</th>
              <th className="p-1 font-medium">{t('app:payroll.items.rate')}</th>
              <th className="p-1 font-medium">{t('app:payroll.items.share')}</th>
              <th className="p-1 font-medium">{t('app:payroll.items.amount')}</th>
              <th className="p-1 font-medium">{t('app:payroll.items.taxFree')}</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {line.items.map((item, index) => (
              <tr key={`${item.componentKey}-${String(index)}`}>
                <td className="p-1">{itemLabel(t, item, locale)}</td>
                <td className="p-1">{formatMinutesAsHours(item.minutes)}</td>
                <td className="p-1">
                  {item.rateCents === null ? '–' : formatCents(item.rateCents, locale)}
                </td>
                <td className="p-1">
                  {item.basisPoints === null ? '–' : formatBasisPoints(item.basisPoints, locale)}
                </td>
                <td className="p-1">{formatCents(item.amountCents, locale)}</td>
                <td className="p-1">
                  {item.taxFreeCents === null ? '–' : formatCents(item.taxFreeCents, locale)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      {line.credits.length > 0 && (
        <section aria-label={t('app:payroll.creditsTitle')} className="grid gap-1 text-sm">
          {creditKinds.map((kind) => {
            const credits = line.credits.filter((credit) => credit.kind === kind);
            if (credits.length === 0) return null;
            return (
              <div key={kind}>
                <h4 className="font-medium">
                  {t(`payroll:credits.${kind}`)} · {formatMinutesAsHours(line.creditMinutes[kind])}
                </h4>
                <ul>
                  {credits.map((credit) => (
                    <li key={credit.date}>
                      {formatFullDate(credit.date, locale)} · {formatMinutesAsHours(credit.minutes)}{' '}
                      ({t(`payroll:creditSource.${credit.source}`)})
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </section>
      )}
      <section aria-label={t('app:payroll.warningsTitle')} className="text-sm">
        <WarningList warnings={line.warnings} locale={locale} />
      </section>
    </div>
  );
}
