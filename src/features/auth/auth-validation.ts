import { passwordSchema } from '@kvnann/gastroflow-contracts';
import type { MessageOverride } from '@/lib/form/validation-message';

/** Messages of the password, authenticator code and password confirmation fields. */
export const authMessages: MessageOverride = (t, issue) => {
  if (issue.input === undefined || issue.input === '') return undefined;
  if (issue.code === 'invalid_format') {
    return issue.format === 'email' ? undefined : t('auth:validation.totpFormat');
  }
  if (issue.code === 'custom') return t('auth:validation.passwordsMismatch');
  if (issue.path?.[0] === 'password' && (issue.code === 'too_small' || issue.code === 'too_big')) {
    return t('auth:validation.passwordLength', {
      min: passwordSchema.minLength,
      max: passwordSchema.maxLength,
    });
  }
  return undefined;
};
