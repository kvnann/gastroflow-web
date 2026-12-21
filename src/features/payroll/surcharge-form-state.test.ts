import { surchargePresets } from '@kvnann/gastroflow-domain';
import { describe, expect, test } from 'vitest';
import { fromPresets, fromRules, toRequest } from './surcharge-form-state';

describe('surcharge form state', () => {
  test('the German preset is the nine rows 25, 40, 50, 125, 150 ×4, 125 percent', () => {
    const rows = fromPresets('DE', '2026-12-01', 'de');
    expect(rows.map((row) => row.percent)).toEqual([
      '25',
      '40',
      '50',
      '125',
      '150',
      '150',
      '150',
      '150',
      '125',
    ]);
  });

  test('the preset round-trips to the rules it came from', () => {
    const presets = surchargePresets('DE', '2026-12-01');
    const result = toRequest(fromPresets('DE', '2026-12-01', 'de'), 3, 'de');
    expect(result).toEqual({ ok: true, request: { rules: presets, version: 3 } });
  });

  test('saved rules come back as rows and a decimal percent is sent as basis points', () => {
    const [night] = surchargePresets('DE', '2026-12-01');
    if (!night) throw new Error('no preset');
    const saved = { ...night, id: '0195f3a0-7b1c-7d2e-8f3a-000000000001' };
    const rows = fromRules([saved], 'de');
    expect(rows[0]?.percent).toBe('25');
    const edited = rows.map((row) => ({ ...row, percent: '25,5' }));
    const result = toRequest(edited, 1, 'de');
    expect(result.ok && result.request.rules[0]?.basisPoints).toBe(2550);
  });

  test('a special day without a date and an invalid percent are refused before sending', () => {
    const rows = fromPresets('DE', '2026-12-01', 'de');
    const special = rows.findIndex((row) => row.kind === 'special_day');
    const broken = rows.map((row, index) =>
      index === special
        ? { ...row, monthDay: { month: '', day: '' } }
        : index === 0
          ? { ...row, percent: '0' }
          : row,
    );
    const result = toRequest(broken, 1, 'de');
    expect(result).toEqual({
      ok: false,
      issues: [
        { row: 0, field: 'percent' },
        { row: special, field: 'monthDay' },
      ],
    });
  });

  test('an impossible date such as 31 February is refused', () => {
    const rows = fromPresets('DE', '2026-12-01', 'de').map((row) =>
      row.kind === 'special_day' ? { ...row, monthDay: { month: '2', day: '31' } } : row,
    );
    const result = toRequest(rows, 1, 'de');
    expect(result.ok).toBe(false);
    expect(!result.ok && result.issues.every((issue) => issue.field === 'monthDay')).toBe(true);
  });
});
