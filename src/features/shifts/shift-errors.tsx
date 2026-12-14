import { ApiError, laborRuleViolationDetailsSchema } from '@kvnann/gastroflow-contracts';
import type { LaborViolation } from '@kvnann/gastroflow-domain';
import type { Locale } from '@kvnann/gastroflow-i18n';
import type { TFunction } from 'i18next';
import { toast } from 'sonner';
import { errorMessage } from '@/features/auth/auth-errors';
import { formatViolation } from '@/lib/time-format';

/** The rule violations an API error carries (`LABOR_RULE_VIOLATION`); empty for any other error. */
export function violationsOf(error: unknown): LaborViolation[] {
  if (!(error instanceof ApiError) || error.code !== 'LABOR_RULE_VIOLATION') return [];
  const parsed = laborRuleViolationDetailsSchema.safeParse(error.details);
  return parsed.success ? parsed.data : [];
}

/** True when another manager changed or deleted the shift since it was loaded. */
export function isVersionConflict(error: unknown): boolean {
  return error instanceof ApiError && error.code === 'VERSION_CONFLICT';
}

/** The text for a failed shift write; a conflict gets the plan-specific wording. */
export function shiftErrorText(t: TFunction, error: unknown): string {
  return isVersionConflict(error) ? t('shifts:editor.conflict') : errorMessage(t, error);
}

/** Tells the user why a drag or edit was refused, listing the rule violations when there are some. */
export function toastShiftError(t: TFunction, locale: Locale, error: unknown): void {
  const violations = violationsOf(error);
  toast.error(shiftErrorText(t, error), {
    ...(violations.length > 0
      ? {
          description: (
            <ul className="list-disc pl-4">
              {violations.map((violation, index) => (
                <li key={violation.code + String(index)}>
                  {formatViolation(t, violation, locale)}
                </li>
              ))}
            </ul>
          ),
        }
      : {}),
  });
}
