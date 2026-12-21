import type { PayrollWarningValue } from '@kvnann/gastroflow-contracts';
import { payrollWarningCodes } from '@kvnann/gastroflow-domain';
import type { Locale } from '@kvnann/gastroflow-i18n';
import type { TFunction } from 'i18next';
import { formatCents } from '@/lib/money';
import { formatFullDate } from '@/features/time-tracking/format';
import { formatMinutesAsHours } from './format';

type Details = NonNullable<PayrollWarningValue['details']>;

const known = (code: string): boolean => (payrollWarningCodes as readonly string[]).includes(code);

/** Warnings this client has a text for; a newer server may send others. */
export function knownWarnings<W extends { code: string }>(warnings: readonly W[]): W[] {
  return warnings.filter((warning) => known(warning.code));
}

/**
 * The readable sentence of a warning. The API's details (cents, minutes, ISO dates) are formatted
 * into the placeholders of the shared texts.
 */
export function warningText(t: TFunction, warning: PayrollWarningValue, locale: Locale): string {
  const d: Details = warning.details ?? {};
  const num = (key: string): number => (typeof d[key] === 'number' ? d[key] : 0);
  const str = (key: string): string => (typeof d[key] === 'string' ? d[key] : '');
  const list = (key: string): string => {
    const value = d[key];
    return Array.isArray(value) ? value.map((date) => formatFullDate(date, locale)).join(', ') : '';
  };
  const base = t(`payroll:warnings.${warning.code}`, {
    minutes: num('minutes'),
    dates: list('dates'),
    rate: formatCents(num('rateCents'), locale),
    minimum: formatCents(num('minimumCents'), locale),
    difference: formatMinutesAsHours(Math.abs(num('differenceMinutes'))),
    date: str('lastPaidDate') ? formatFullDate(str('lastPaidDate'), locale) : '',
  });
  switch (warning.code) {
    case 'MINIJOB_CAP_EXCEEDED':
      return d.grossCents === undefined
        ? base
        : `${base} ${t('app:payroll.minijobDetail', {
            gross: formatCents(num('grossCents'), locale),
            cap: formatCents(num('capCents'), locale),
          })}`;
    case 'VACATION_DAYS_ADJUSTED':
      return `${base} ${t('app:payroll.vacationAdjustedHint')}`;
    default:
      return base;
  }
}
