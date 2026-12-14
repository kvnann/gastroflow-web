import type { Locale } from '@kvnann/gastroflow-i18n';

function atNoon(date: string): Date {
  // Noon UTC keeps the calendar day in every zone, so the formatters below can pin UTC.
  return new Date(`${date}T12:00:00Z`);
}

/** Short weekday and day of month of a calendar date, e.g. `Di. 15.12.`. */
export function formatDay(date: string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    day: 'numeric',
    month: 'numeric',
    timeZone: 'UTC',
  }).format(atNoon(date));
}

/** A calendar date as day and month, e.g. `15.12.`. */
export function formatShortDate(date: string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'numeric',
    timeZone: 'UTC',
  }).format(atNoon(date));
}
