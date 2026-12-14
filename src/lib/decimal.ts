import type { Locale } from '@kvnann/gastroflow-i18n';

const separators: Record<Locale, { decimal: string; group: string }> = {
  de: { decimal: ',', group: '.' },
  en: { decimal: '.', group: ',' },
};

function escape(separator: string): string {
  return `\\${separator}`;
}

/**
 * Splits a number typed in the locale's notation into integer digits and fraction digits.
 * Returns null for anything but an unsigned number with at most `maxFraction` decimals and
 * correctly placed thousands separators.
 */
export function splitDecimal(
  input: string,
  locale: Locale,
  maxFraction: number,
): { whole: string; fraction: string } | null {
  const { decimal, group } = separators[locale];
  const pattern = new RegExp(
    `^(\\d+|\\d{1,3}(?:${escape(group)}\\d{3})+)(?:${escape(decimal)}(\\d{1,${String(maxFraction)}}))?$`,
  );
  const match = pattern.exec(input.trim());
  if (!match) return null;
  return { whole: (match[1] ?? '').replaceAll(group, ''), fraction: match[2] ?? '' };
}
