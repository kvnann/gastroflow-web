import type { LaborViolation } from '@kvnann/gastroflow-domain';
import type { Locale } from '@kvnann/gastroflow-i18n';
import { describe, expect, test } from 'vitest';
import { i18n } from '@/lib/i18n';
import { t } from '@/test/translate';
import { formatMinutesAsHours, formatShiftTimes, formatViolation } from './time-format';

describe('formatMinutesAsHours', () => {
  test.each<[number, Locale, string]>([
    [450, 'de', '7,5 h'],
    [450, 'en', '7.5 h'],
    [480, 'de', '8 h'],
    [630, 'de', '10,5 h'],
  ])('formatMinutesAsHours(%i, %s)', (minutes, locale, expected) => {
    expect(formatMinutesAsHours(minutes, locale)).toBe(expected);
  });
});

describe('formatShiftTimes', () => {
  test('a day shift shows start and end', () => {
    expect(formatShiftTimes({ startTime: '09:00', endTime: '17:30' })).toBe('09:00–17:30');
  });

  test('night shift marks the next day', () => {
    expect(formatShiftTimes({ startTime: '22:00', endTime: '06:00' })).toBe('22:00–06:00 (+1)');
  });
});

describe('formatViolation', () => {
  const violation = (overrides: Partial<LaborViolation>): LaborViolation => ({
    code: 'MAX_DAILY_MINUTES',
    severity: 'hard',
    limit: null,
    actual: null,
    conflictingShiftId: null,
    ...overrides,
  });

  test('durations read as hours', () => {
    expect(formatViolation(i18n.t, violation({ limit: 600, actual: 690 }), 'de')).toBe(
      t('shifts:violations.MAX_DAILY_MINUTES', { limit: '10 h', actual: '11,5 h' }),
    );
    expect(
      formatViolation(i18n.t, violation({ code: 'REST_PERIOD', limit: 660, actual: 480 }), 'en'),
    ).toBe(t('shifts:violations.REST_PERIOD', { limit: '11 h', actual: '8 h' }));
  });

  test('the minors night window reads as clock times', () => {
    expect(
      formatViolation(i18n.t, violation({ code: 'MINOR_NIGHT', limit: 1200, actual: 1290 }), 'de'),
    ).toBe(t('shifts:violations.MINOR_NIGHT', { limit: '20:00', actual: '21:30' }));
  });

  test('day and Sunday counts stay plain numbers', () => {
    expect(
      formatViolation(i18n.t, violation({ code: 'MINOR_MAX_DAYS', limit: 5, actual: 6 }), 'de'),
    ).toBe(t('shifts:violations.MINOR_MAX_DAYS', { limit: 5, actual: 6 }));
  });

  test('a rule without numbers needs none', () => {
    expect(formatViolation(i18n.t, violation({ code: 'OVERLAP' }), 'de')).toBe(
      t('shifts:violations.OVERLAP'),
    );
  });
});
