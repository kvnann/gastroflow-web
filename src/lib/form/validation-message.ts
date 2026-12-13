import type { TFunction } from 'i18next';
import type { z } from 'zod';

/** Returns a translated message for an issue a form knows better than the generic rules, else undefined. */
export type MessageOverride = (t: TFunction, issue: z.core.$ZodRawIssue) => string | undefined;

/**
 * Maps a zod issue to a translated message so raw zod text never reaches the UI. A form's
 * `override` is consulted first; the generic messages cover empty values and malformed emails.
 */
export function validationMessage(
  t: TFunction,
  issue: z.core.$ZodRawIssue,
  override?: MessageOverride,
): string {
  const specific = override?.(t, issue);
  if (specific !== undefined) return specific;
  if (issue.input === undefined || issue.input === '') return t('app:validation.required');
  if (issue.code === 'invalid_format' && issue.format === 'email') return t('app:validation.email');
  return t('app:validation.invalid');
}
