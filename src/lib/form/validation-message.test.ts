import { describe, expect, test } from 'vitest';
import { z } from 'zod';
import { i18n } from '@/lib/i18n';
import { t } from '@/test/translate';
import { validationMessage } from './validation-message';

function firstIssue(schema: z.ZodType, input: unknown): z.core.$ZodRawIssue {
  const result = schema.safeParse(input, { reportInput: true });
  const issue = result.error?.issues[0];
  if (!issue) throw new Error('The input is valid');
  // Finalised issues carry the same fields the resolver's error map reads.
  return issue as unknown as z.core.$ZodRawIssue;
}

describe('validationMessage', () => {
  test('empty values read as required', () => {
    expect(validationMessage(i18n.t, firstIssue(z.string().min(1), ''))).toBe(
      t('app:validation.required'),
    );
  });

  test('a malformed email gets the email message', () => {
    expect(validationMessage(i18n.t, firstIssue(z.email(), 'nope'))).toBe(
      t('app:validation.email'),
    );
  });

  test('any other issue gets the generic message', () => {
    expect(validationMessage(i18n.t, firstIssue(z.string().max(2), 'abc'))).toBe(
      t('app:validation.invalid'),
    );
  });

  test('a form override wins over the generic messages', () => {
    const issue = firstIssue(z.string().max(2), 'abc');
    expect(validationMessage(i18n.t, issue, () => 'custom')).toBe('custom');
  });

  test('an override that does not know the issue falls back to the generic message', () => {
    const issue = firstIssue(z.string().max(2), 'abc');
    expect(validationMessage(i18n.t, issue, () => undefined)).toBe(t('app:validation.invalid'));
  });
});
