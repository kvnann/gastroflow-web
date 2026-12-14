import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useMemo } from 'react';
import { useForm, type DefaultValues, type FieldValues } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { z } from 'zod';
import { validationMessage, type MessageOverride } from './validation-message';

/**
 * `useForm` wired to a zod schema with translated field errors. Fields that show an error
 * are validated again when the language changes, so no message stays in the old language.
 */
export function useZodForm<S extends z.ZodType<FieldValues, FieldValues>>(
  schema: S,
  defaultValues: DefaultValues<z.input<S>>,
  override?: MessageOverride,
) {
  const { t, i18n } = useTranslation();
  const resolver = useMemo(
    () => zodResolver(schema, { error: (issue) => validationMessage(t, issue, override) }),
    [schema, t, override],
  );
  const form = useForm<z.input<S>, unknown, z.output<S>>({ resolver, defaultValues });
  const { trigger, formState } = form;
  const erroredFields = Object.keys(formState.errors);
  const hasErrors = erroredFields.length > 0;

  useEffect(() => {
    // `t` changes with the language; the resolver above already uses the new one.
    if (hasErrors) void trigger(erroredFields as never);
    // Only a language change should re-run this, not every new error.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i18n.language, trigger]);

  return form;
}
