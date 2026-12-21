import { ApiError } from '@kvnann/gastroflow-contracts';
import { describe, expect, test } from 'vitest';
import { i18n } from '@/lib/i18n';
import { t } from '@/test/translate';
import { payrollErrorMessage } from './payroll-errors';

describe('payrollErrorMessage', () => {
  test('missing rules means the minimum wage or Minijob cap, not surcharge rules', () => {
    const text = payrollErrorMessage(new ApiError(422, 'PAYROLL_RULES_MISSING'), i18n.t);
    expect(text).toBe(t('app:payroll.rulesMissing'));
    expect(text).toMatch(/Mindestlohn/);
  });

  test('other payroll codes keep the shared text', () => {
    expect(payrollErrorMessage(new ApiError(409, 'PAYROLL_INPUTS_CHANGED'), i18n.t)).toBe(
      t('errors:PAYROLL_INPUTS_CHANGED'),
    );
  });
});
