import {
  timeOfMinutes,
  type LaborRuleCode,
  type LaborViolation,
  minutesOfDay,
} from '@kvnann/gastroflow-domain';
import type { Locale } from '@kvnann/gastroflow-i18n';
import type { TFunction } from 'i18next';

/** Minutes as hours with up to two decimals in the locale's notation, e.g. `7,5 h`. */
export function formatMinutesAsHours(minutes: number, locale: Locale): string {
  const hours = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(minutes / 60);
  return `${hours} h`;
}

/** `HH:mm–HH:mm`; a shift that ends at or before its start ends the next day and gets ` (+1)`. */
export function formatShiftTimes(shift: { startTime: string; endTime: string }): string {
  const nextDay = minutesOfDay(shift.endTime) <= minutesOfDay(shift.startTime);
  return `${shift.startTime}–${shift.endTime}${nextDay ? ' (+1)' : ''}`;
}

type Unit = 'hours' | 'clock' | 'count';

const units: Record<LaborRuleCode, Unit> = {
  MAX_DAILY_MINUTES: 'hours',
  REST_PERIOD: 'hours',
  BREAK_TOO_SHORT: 'hours',
  OVERLAP: 'count',
  MINOR_NIGHT: 'clock',
  MINOR_WEEKLY_MAX: 'hours',
  MINOR_MAX_DAYS: 'count',
  WEEKLY_AVERAGE: 'hours',
  SUNDAYS_FREE: 'count',
};

function formatValue(value: number | null, unit: Unit, locale: Locale): string {
  if (value === null) return '';
  if (unit === 'hours') return formatMinutesAsHours(value, locale);
  if (unit === 'clock') return timeOfMinutes(value);
  return String(value);
}

/** The translated text of a rule violation; `limit` and `actual` are shown in the unit of their rule. */
export function formatViolation(t: TFunction, violation: LaborViolation, locale: Locale): string {
  const unit = units[violation.code];
  return t(`shifts:violations.${violation.code}`, {
    limit: formatValue(violation.limit, unit, locale),
    actual: formatValue(violation.actual, unit, locale),
  });
}
