import { describe, expect, test } from 'vitest';
import { formatBasisPoints, formatMinutesAsHours } from './format';

describe('payroll format', () => {
  test('basis points as a percentage in the locale', () => {
    expect(formatBasisPoints(12500, 'de')).toBe('125 %');
    expect(formatBasisPoints(2550, 'de')).toBe('25,5 %');
    expect(formatBasisPoints(2550, 'en')).toBe('25.5 %');
  });

  test('minutes as hours, null as a dash', () => {
    expect(formatMinutesAsHours(450)).toBe('7:30 h');
    expect(formatMinutesAsHours(null)).toBe('–');
  });
});
