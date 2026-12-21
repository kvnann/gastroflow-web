import { describe, expect, test } from 'vitest';
import { basisPointsToPercent, percentToBasisPoints } from './percent';

describe('percentToBasisPoints', () => {
  test.each([
    ['25', 'de', 2500],
    ['25,5', 'de', 2550],
    ['25.5', 'en', 2550],
    ['300', 'de', 30000],
    ['0', 'de', null],
    ['300,01', 'de', null],
    ['25,555', 'de', null],
    ['abc', 'de', null],
    ['', 'de', null],
    ['25.5', 'de', 2550],
    ['25,5', 'en', 2550],
  ] as const)('%s in %s is %s', (input, locale, expected) => {
    expect(percentToBasisPoints(input, locale)).toBe(expected);
  });

  test('basis points back to the text a user would type', () => {
    expect(basisPointsToPercent(2550, 'de')).toBe('25,5');
    expect(basisPointsToPercent(2550, 'en')).toBe('25.5');
    expect(basisPointsToPercent(12500, 'de')).toBe('125');
  });
});
