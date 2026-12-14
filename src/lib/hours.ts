import type { Locale } from '@kvnann/gastroflow-i18n';
import { splitDecimal } from './decimal';

/** The contract schema's ceiling for weekly working time. */
const maxWeeklyMinutes = 3600;

/** Weekly hours with up to two decimals (`38,5` in de) as integer minutes; null when invalid or above 60 hours. */
export function parseHoursToMinutes(input: string, locale: Locale): number | null {
  const parts = splitDecimal(input, locale, 2);
  if (!parts) return null;
  const minutes = Math.round(Number(`${parts.whole}.${parts.fraction || '0'}`) * 60);
  return minutes <= maxWeeklyMinutes ? minutes : null;
}

/** Minutes as the plain hours number a user would type back into an hours field. */
export function minutesToInput(minutes: number, locale: Locale): string {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 2, useGrouping: false }).format(
    minutes / 60,
  );
}
