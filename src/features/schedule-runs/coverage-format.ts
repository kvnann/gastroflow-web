import type { Locale } from '@kvnann/gastroflow-i18n';

/** Coverage as a percentage with one decimal, e.g. `98,7`. */
export function coveragePercent(permille: number, locale: Locale): string {
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(permille / 10);
}
