import type { Locale } from '@kvnann/gastroflow-i18n';
import { formatDuration } from '@/features/time-tracking/format';

/** Minutes as `7:30 h`; no value as a dash. */
export function formatMinutesAsHours(minutes: number | null): string {
  return minutes === null ? '–' : formatDuration(minutes);
}

/** Basis points as a percentage: `2500` is `25 %`, `2550` is `25,5 %` in German. */
export function formatBasisPoints(basisPoints: number, locale: Locale): string {
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(basisPoints / 100)} %`;
}

/** Minutes with a sign for differences: `-2:30 h`; no value as a dash. */
export function formatSignedHours(minutes: number | null): string {
  if (minutes === null) return '–';
  return `${minutes < 0 ? '−' : ''}${formatDuration(Math.abs(minutes))}`;
}
