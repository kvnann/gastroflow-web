import { addDays, localDateTime } from '@kvnann/gastroflow-domain';
import type { Locale } from '@kvnann/gastroflow-i18n';

/** Minutes as hours and minutes, e.g. `7:30 h`. */
export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  return `${String(hours)}:${String(minutes % 60).padStart(2, '0')} h`;
}

/** `HH:mm` of an instant in the store's zone. */
export function formatClock(instant: string, timeZone: string): string {
  return localDateTime(new Date(instant), timeZone).time;
}

/** A calendar day as `dd.MM.yyyy` in the locale. */
export function formatFullDate(date: string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${date}T12:00:00Z`));
}

/**
 * Date and time of an instant in the store's zone. Local midnight reads as `24:00` of the day
 * before, because a month closes at the end of its last day.
 */
export function formatMonthBoundary(instant: string, locale: Locale, timeZone: string): string {
  const { date, time } = localDateTime(new Date(instant), timeZone);
  return time === '00:00'
    ? `${formatFullDate(addDays(date, -1), locale)}, 24:00`
    : `${formatFullDate(date, locale)}, ${time}`;
}

/** A date and time in the store's zone for history lines: `dd.MM.yyyy, HH:mm`. */
export function formatDateTime(instant: string, locale: Locale, timeZone: string): string {
  const { date, time } = localDateTime(new Date(instant), timeZone);
  return `${formatFullDate(date, locale)}, ${time}`;
}

/** Long month name and year, e.g. `Januar 2027`. */
export function formatMonthName(month: string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${month}-15T12:00:00Z`));
}
