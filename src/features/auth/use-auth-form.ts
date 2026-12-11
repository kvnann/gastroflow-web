import { zodResolver } from '@hookform/resolvers/zod';
import { useMemo } from 'react';
import { useForm, type DefaultValues, type FieldValues } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import type { z } from 'zod';
import { validationMessage } from './auth-errors';

/** `useForm` wired to a zod schema with translated field errors. */
export function useAuthForm<S extends z.ZodType<FieldValues, FieldValues>>(
  schema: S,
  defaultValues: DefaultValues<z.input<S>>,
) {
  const { t } = useTranslation();
  const resolver = useMemo(
    () => zodResolver(schema, { error: (issue) => validationMessage(t, issue) }),
    [schema, t],
  );
  return useForm<z.input<S>, unknown, z.output<S>>({ resolver, defaultValues });
}
