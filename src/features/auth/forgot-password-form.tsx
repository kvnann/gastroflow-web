import { ApiError, endpoints, forgotPasswordRequestSchema } from '@kvnann/gastroflow-contracts';
import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Form } from '@/components/ui/form';
import { api } from '@/lib/api';
import { errorMessage } from './auth-errors';
import { TextField } from './text-field';
import { useAuthForm } from './use-auth-form';

/** Requests a reset link; every outcome except rate limiting looks the same to avoid account enumeration. */
export function ForgotPasswordForm() {
  const { t } = useTranslation('auth');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const form = useAuthForm(forgotPasswordRequestSchema, { email: '' });

  const onSubmit = form.handleSubmit(async (body) => {
    setError(null);
    try {
      await api.call(endpoints.auth.forgotPassword, { body });
    } catch (caught) {
      if (caught instanceof ApiError && caught.code === 'RATE_LIMITED') {
        setError(errorMessage(t, caught));
        return;
      }
    }
    setSent(true);
  });

  if (sent) {
    return (
      <>
        <p>{t('forgot.sent')}</p>
        <Link to="/login" className="text-center text-sm underline">
          {t('forgot.back')}
        </Link>
      </>
    );
  }
  return (
    <Form {...form}>
      <form noValidate className="grid gap-4" onSubmit={(event) => void onSubmit(event)}>
        <TextField
          control={form.control}
          name="email"
          label={t('forgot.email')}
          type="email"
          autoComplete="email"
        />
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <Button type="submit" disabled={form.formState.isSubmitting}>
          {t('forgot.submit')}
        </Button>
        <Link to="/login" className="text-center text-sm underline">
          {t('forgot.back')}
        </Link>
      </form>
    </Form>
  );
}
