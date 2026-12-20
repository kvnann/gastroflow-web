import { describe, expect, test } from 'vitest';
import { formatDayCount, formatDays, formatDeadline } from './days-format';

describe('formatDays', () => {
  test('uses the locale decimals and the plural of the unit', () => {
    expect(formatDays(2.5, 'de')).toBe('2,5 Tage');
    expect(formatDays(1, 'de')).toBe('1 Tag');
    expect(formatDays(1, 'en')).toBe('1 day');
    expect(formatDays(0.5, 'en')).toBe('0.5 days');
  });

  test('formatDayCount is the bare number', () => {
    expect(formatDayCount(22.5, 'de')).toBe('22,5');
  });
});

describe('formatDeadline', () => {
  test('shows date and time in the store zone', () => {
    expect(formatDeadline('2026-12-15T17:30:00.000Z', 'Europe/Berlin', 'de')).toMatch(
      /15\.12\.2026, 18:30/,
    );
  });

  test('names the zone when it differs from the browser zone', () => {
    const browser = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const other = browser === 'Asia/Tokyo' ? 'Europe/Berlin' : 'Asia/Tokyo';
    expect(formatDeadline('2026-12-15T17:30:00.000Z', other, 'en')).toMatch(/GMT|JST|CET/);
    expect(formatDeadline('2026-12-15T17:30:00.000Z', browser, 'en')).not.toMatch(/GMT|UTC/);
  });
});
