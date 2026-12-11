import { ApiError, errorCodes, passwordSchema } from '@kvnann/gastroflow-contracts';
import type { TFunction } from 'i18next';
import type { z } from 'zod';

/** Translated message for an API failure; unknown codes fall back to the generic error. */
export function errorMessage(t: TFunction, error: unknown): string {
  const known = error instanceof ApiError && (errorCodes as readonly string[]).includes(error.code);
  return t(`errors:${known ? error.code : 'INTERNAL'}`);
}

/** Maps a zod issue to a translated `auth:validation.*` message, so raw zod text never reaches the UI. */
export function validationMessage(t: TFunction, issue: z.core.$ZodRawIssue): string {
  if (issue.input === undefined || issue.input === '') return t('auth:validation.required');
  if (issue.code === 'invalid_format') {
    return issue.format === 'email' ? t('auth:validation.email') : t('auth:validation.totpFormat');
  }
  if (issue.code === 'custom') return t('auth:validation.passwordsMismatch');
  if (issue.path?.[0] === 'password' && (issue.code === 'too_small' || issue.code === 'too_big')) {
    return t('auth:validation.passwordLength', {
      min: passwordSchema.minLength,
      max: passwordSchema.maxLength,
    });
  }
  return t('errors:VALIDATION_FAILED');
}
