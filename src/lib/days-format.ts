import type { Locale } from '@kvnann/gastroflow-i18n';

const units: Record<Locale, { one: string; other: string }> = {
  de: { one: 'Tag', other: 'Tage' },
  en: { one: 'day', other: 'days' },
};

/** A day amount as a plain number in the locale's notation, e.g. `2,5`. */
export function formatDayCount(days: number, locale: Locale): string {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(days);
}

/** A day amount with its unit, e.g. `2,5 Tage` or `1 day`. */
export function formatDays(days: number, locale: Locale): string {
  const form = new Intl.PluralRules(locale).select(days) === 'one' ? 'one' : 'other';
  return `${formatDayCount(days, locale)} ${units[locale][form]}`;
}

/** Date and time of an instant in the store's zone; the zone is named when the browser's differs. */
export function formatDeadline(instant: string | Date, storeZone: string, locale: Locale): string {
  const browserZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  return new Intl.DateTimeFormat(locale, {
    timeZone: storeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    ...(browserZone === storeZone ? {} : { timeZoneName: 'short' as const }),
  }).format(typeof instant === 'string' ? new Date(instant) : instant);
}
