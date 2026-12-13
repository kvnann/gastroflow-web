import type { Locale } from '@kvnann/gastroflow-i18n';
import { describe, expect, test } from 'vitest';
import { formatMinutesAsHours, minutesToInput, parseHoursToMinutes } from './hours';

describe('parseHoursToMinutes', () => {
  test.each<[string, Locale, number | null]>([
    ['38,5', 'de', 2310],
    ['40', 'en', 2400],
    ['38.5', 'en', 2310],
    ['60', 'de', 3600],
    ['61', 'de', null],
    ['60,5', 'de', null],
    ['38.5', 'de', null],
    ['40,123', 'de', null],
    ['-1', 'en', null],
    ['', 'en', null],
  ])('parseHoursToMinutes(%s, %s) -> %s', (input, locale, expected) => {
    expect(parseHoursToMinutes(input, locale)).toBe(expected);
  });
});

describe('formatting', () => {
  test('shows hours with the locale decimal separator', () => {
    expect(formatMinutesAsHours(2310, 'de')).toContain('38,5');
    expect(formatMinutesAsHours(2310, 'en')).toContain('38.5');
  });

  test('round-trips through the input notation', () => {
    expect(minutesToInput(2310, 'de')).toBe('38,5');
    expect(parseHoursToMinutes(minutesToInput(2310, 'de'), 'de')).toBe(2310);
  });
});
