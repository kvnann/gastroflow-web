import type { Locale } from '@kvnann/gastroflow-i18n';
import { describe, expect, test } from 'vitest';
import { formatCents, parseEuroToCents } from './money';

describe('parseEuroToCents', () => {
  test.each<[string, Locale, number | null]>([
    ['14,50', 'de', 1450],
    ['14.50', 'en', 1450],
    ['1.234,50', 'de', 123450],
    ['1,234.50', 'en', 123450],
    ['14', 'de', 1400],
    ['14,5', 'de', 1450],
    ['14,505', 'de', null],
    ['14.505', 'en', null],
    ['14.50', 'de', null],
    ['14,50', 'en', null],
    ['-1', 'de', null],
    ['', 'de', null],
    ['abc', 'en', null],
  ])('parseEuroToCents(%s, %s) -> %s', (input, locale, expected) => {
    expect(parseEuroToCents(input, locale)).toBe(expected);
  });
});

describe('formatCents', () => {
  test('formats euros in the locale notation', () => {
    expect(formatCents(1450, 'de')).toMatch(/^14,50\s€$/);
    expect(formatCents(1450, 'en')).toBe('€14.50');
  });
});
