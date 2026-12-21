import {
  surchargeKinds,
  surchargeComponentKey,
  type SurchargeKind,
} from '@kvnann/gastroflow-domain';
import type { Locale } from '@kvnann/gastroflow-i18n';
import type { TFunction } from 'i18next';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { selectClass } from '@/features/time-tracking/time-errors';
import { formatBasisPoints } from './format';
import { percentToBasisPoints } from './percent';

export interface WageTypeRow {
  componentKey: string;
  /** Text of the number field; empty until the owner enters it. */
  wageType: string;
  transfer: 'hours' | 'amount';
}

function componentLabel(t: TFunction, key: string, locale: Locale): string {
  const [component, kind, basisPoints] = key.split(':');
  if (component === 'surcharge' && kind && basisPoints) {
    return `${t(`payroll:surchargeKinds.${kind}`, { defaultValue: kind })} ${formatBasisPoints(Number(basisPoints), locale)}`;
  }
  return t(`payroll:components.${key}`, { defaultValue: key });
}

/** The wage-type mapping: one row per pay component, plus custom surcharge keys. */
export function WageTypeTable({
  rows,
  locale,
  disabled,
  defaultKeys,
  onChange,
}: {
  rows: readonly WageTypeRow[];
  locale: Locale;
  disabled: boolean;
  defaultKeys: ReadonlySet<string>;
  onChange: (rows: WageTypeRow[]) => void;
}) {
  const { t } = useTranslation(['payroll', 'app']);
  const [kind, setKind] = useState<SurchargeKind>('night');
  const [percent, setPercent] = useState('');
  const basisPoints = percentToBasisPoints(percent, locale);
  const update = (index: number, next: Partial<WageTypeRow>): void => {
    onChange(rows.map((row, i) => (i === index ? { ...row, ...next } : row)));
  };
  const add = (): void => {
    if (basisPoints === null) return;
    const componentKey = surchargeComponentKey({ kind, basisPoints });
    if (!rows.some((row) => row.componentKey === componentKey)) {
      onChange([...rows, { componentKey, wageType: '', transfer: 'amount' }]);
    }
    setPercent('');
  };
  return (
    <div className="grid gap-3">
      <table className="w-full max-w-2xl text-left text-sm">
        <thead className="text-muted-foreground">
          <tr>
            <th className="p-2 font-medium">{t('app:payroll.settingsPage.component')}</th>
            <th className="p-2 font-medium">{t('payroll:datev.wageType')}</th>
            <th className="p-2 font-medium">{t('app:payroll.settingsPage.transfer')}</th>
            <th />
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((row, index) => (
            <tr key={row.componentKey}>
              <td className="p-2">{componentLabel(t, row.componentKey, locale)}</td>
              <td className="p-2">
                <Input
                  type="number"
                  min={1}
                  max={9999}
                  className="w-28"
                  aria-label={`${t('payroll:datev.wageType')} ${componentLabel(t, row.componentKey, locale)}`}
                  value={row.wageType}
                  disabled={disabled}
                  onChange={(event) => {
                    update(index, { wageType: event.target.value });
                  }}
                />
              </td>
              <td className="p-2">
                {/* The salary has no minutes, so it can only be sent as an amount. */}
                <select
                  className={`${selectClass} w-32`}
                  value={row.transfer}
                  disabled={disabled || row.componentKey === 'salary'}
                  onChange={(event) => {
                    update(index, {
                      transfer: event.target.value === 'hours' ? 'hours' : 'amount',
                    });
                  }}
                >
                  <option value="hours">{t('app:payroll.settingsPage.hours')}</option>
                  <option value="amount">{t('app:payroll.settingsPage.amount')}</option>
                </select>
              </td>
              <td className="p-2">
                {!defaultKeys.has(row.componentKey) && !disabled && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      onChange(rows.filter((_, i) => i !== index));
                    }}
                  >
                    ×
                  </Button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!disabled && (
        <fieldset className="flex flex-wrap items-end gap-2">
          <legend className="text-sm font-medium">{t('app:payroll.settingsPage.addCustom')}</legend>
          <select
            aria-label={t('app:payroll.settingsPage.customKind')}
            className={`${selectClass} w-44`}
            value={kind}
            onChange={(event) => {
              setKind(surchargeKinds.find((k) => k === event.target.value) ?? 'night');
            }}
          >
            {surchargeKinds.map((k) => (
              <option key={k} value={k}>
                {t(`payroll:surchargeKinds.${k}`)}
              </option>
            ))}
          </select>
          <Input
            aria-label={t('app:payroll.settingsPage.customPercent')}
            className="w-24"
            inputMode="decimal"
            value={percent}
            onChange={(event) => {
              setPercent(event.target.value);
            }}
          />
          <Button type="button" variant="outline" disabled={basisPoints === null} onClick={add}>
            {t('app:payroll.settingsPage.customAdd')}
          </Button>
        </fieldset>
      )}
    </div>
  );
}
