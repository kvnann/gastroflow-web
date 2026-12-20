import { publicHolidays } from '@kvnann/gastroflow-domain';
import { describe, expect, test } from 'vitest';
import { vacationPreview } from './vacation-preview';

const berlin = publicHolidays('DE-BE', 2026);
const holidays = {
  dates: new Set(berlin.map((holiday) => holiday.date)),
  keys: new Map(berlin.map((holiday) => [holiday.date, holiday.key])),
};

describe('vacation preview', () => {
  test('Easter 2026 in Berlin costs 8 days and names Good Friday and Easter Monday', () => {
    const preview = vacationPreview({
      from: '2026-03-30',
      to: '2026-04-10',
      workingWeekdays: [1, 2, 3, 4, 5],
      holidays,
    });
    expect(preview.days).toBe(8);
    expect(preview.holidaysInside.map((holiday) => holiday.key)).toEqual([
      'good_friday',
      'easter_monday',
    ]);
  });

  test('a Friday to Sunday pattern counts three days', () => {
    expect(
      vacationPreview({
        from: '2026-06-01',
        to: '2026-06-07',
        workingWeekdays: [5, 6, 7],
        holidays,
      }).days,
    ).toBe(3);
  });

  test('an inverted range counts nothing', () => {
    expect(
      vacationPreview({ from: '2026-06-07', to: '2026-06-01', workingWeekdays: [1], holidays })
        .days,
    ).toBe(0);
  });
});
