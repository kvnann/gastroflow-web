import type { Locale } from '@kvnann/gastroflow-i18n';
import { splitDecimal } from './decimal';

/** Euros typed in the locale's notation (`14,50` in de, `14.50` in en) as integer cents; null when invalid or more precise than cents. */
export function parseEuroToCents(input: string, locale: Locale): number | null {
  const parts = splitDecimal(input, locale, 2);
  if (!parts) return null;
  const cents = Number(parts.whole) * 100 + Number(parts.fraction.padEnd(2, '0'));
  return Number.isSafeInteger(cents) ? cents : null;
}

/** Cents as a euro amount in the locale's currency format. */
export function formatCents(cents: number, locale: Locale): string {
  return new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR' }).format(cents / 100);
}

/** Cents as the plain number a user would type back into a money field. */
export function centsToInput(cents: number, locale: Locale): string {
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    useGrouping: false,
  }).format(cents / 100);
}
