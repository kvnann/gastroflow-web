import { ApiError, payrollMonthNotLockedDetailsSchema } from '@kvnann/gastroflow-contracts';
import type { Locale } from '@kvnann/gastroflow-i18n';
import type { TFunction } from 'i18next';
import { errorMessage } from '@/features/auth/auth-errors';
import { formatMonthBoundary } from '@/features/time-tracking/format';

/**
 * The text of a failed payroll call. The shared error texts cover every payroll code; a month
 * that is not locked yet also names the date from the error's details.
 */
export function payrollErrorMessage(
  error: unknown,
  t: TFunction,
  context?: { locale: Locale; timeZone: string },
): string {
  if (error instanceof ApiError && error.code === 'PAYROLL_MONTH_NOT_LOCKED' && context) {
    const details = payrollMonthNotLockedDetailsSchema.safeParse(error.details);
    if (details.success) {
      return t('payroll:monthNotLocked', {
        date: formatMonthBoundary(details.data.lockDueAt, context.locale, context.timeZone),
      });
    }
  }
  // The shared text says "no surcharge rules", but the backend raises this code when the minimum
  // wage or the Minijob cap of the month is missing (follow-up for the next shared release).
  if (error instanceof ApiError && error.code === 'PAYROLL_RULES_MISSING') {
    return t('app:payroll.rulesMissing');
  }
  return errorMessage(t, error);
}
