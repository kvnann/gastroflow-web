import type { Locale } from '@kvnann/gastroflow-i18n';
import { splitDecimal } from '@/lib/decimal';

/** The contract's range for a surcharge: above 0 up to 300 % (basis points 1 to 30 000). */
const maxBasisPoints = 30_000;

/** A percentage typed in the locale's notation (two decimals at most) as basis points; null when invalid or out of range. */
export function percentToBasisPoints(input: string, locale: Locale): number | null {
  const parts = splitDecimal(input, locale, 2);
  if (!parts) return null;
  const basisPoints = Number(parts.whole) * 100 + Number(parts.fraction.padEnd(2, '0'));
  return Number.isSafeInteger(basisPoints) && basisPoints >= 1 && basisPoints <= maxBasisPoints
    ? basisPoints
    : null;
}

/** Basis points as the plain percentage a user would type back into the field. */
export function basisPointsToPercent(basisPoints: number, locale: Locale): string {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 2, useGrouping: false }).format(
    basisPoints / 100,
  );
}
