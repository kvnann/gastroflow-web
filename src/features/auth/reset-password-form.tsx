import { endpoints, passwordSchema } from '@kvnann/gastroflow-contracts';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Form } from '@/components/ui/form';
import { api } from '@/lib/api';
import { errorMessage } from './auth-errors';
import { authMessages } from './auth-validation';

import { TextField } from '@/lib/form/text-field';
import { useZodForm } from '@/lib/form/use-zod-form';

const formSchema = z
  .object({ password: passwordSchema, confirmPassword: z.string() })
  .refine((values) => values.password === values.confirmPassword, { path: ['confirmPassword'] });

/** Sets a new password from the emailed single-use token. */
export function ResetPasswordForm({ token }: { token: string | undefined }) {
  const { t } = useTranslation('auth');
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(token ? null : t('errors:TOKEN_INVALID'));
  const form = useZodForm(formSchema, { password: '', confirmPassword: '' }, authMessages);

  const onSubmit = form.handleSubmit(async ({ password }) => {
    if (!token) return;
    setError(null);
    try {
      await api.call(endpoints.auth.resetPassword, { body: { token, password } });
      setDone(true);
    } catch (caught) {
      setError(errorMessage(t, caught));
    }
  });

  if (done) {
    return (
      <>
        <p>{t('reset.success')}</p>
        <Button asChild>
          <Link to="/login">{t('login.submit')}</Link>
        </Button>
      </>
    );
  }
  return (
    <Form {...form}>
      <form noValidate className="grid gap-4" onSubmit={(event) => void onSubmit(event)}>
        <TextField
          control={form.control}
          name="password"
          label={t('reset.password')}
          type="password"
          autoComplete="new-password"
        />
        <TextField
          control={form.control}
          name="confirmPassword"
          label={t('reset.confirmPassword')}
          type="password"
          autoComplete="new-password"
        />
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <Button type="submit" disabled={form.formState.isSubmitting || !token}>
          {t('reset.submit')}
        </Button>
      </form>
    </Form>
  );
}
