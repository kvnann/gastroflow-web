import { endpoints, registerRequestSchema } from '@kvnann/gastroflow-contracts';
import { resolveLocale } from '@kvnann/gastroflow-i18n';
import { Link, useSearch } from '@tanstack/react-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Form } from '@/components/ui/form';
import { useSession } from '@/features/session/use-session';
import { api } from '@/lib/api';
import { logoutSettled } from '@/lib/pending-logout';
import { errorMessage } from './auth-errors';
import { authMessages } from './auth-validation';

import { TextField } from '@/lib/form/text-field';
import { useZodForm } from '@/lib/form/use-zod-form';

// The locale is the UI language at submit time, not a field the user fills in.
const formSchema = registerRequestSchema.omit({ locale: true });

/** Account registration; business onboarding and terms acceptance are part of Phase 1. */
export function RegisterForm() {
  const { t, i18n } = useTranslation('auth');
  const { signIn } = useSession();
  const redirect = useSearch({ strict: false }).redirect;
  const [error, setError] = useState<string | null>(null);
  const form = useZodForm(
    formSchema,
    { firstName: '', lastName: '', email: '', password: '' },
    authMessages,
  );

  const onSubmit = form.handleSubmit(async (values) => {
    setError(null);
    try {
      await logoutSettled();
      const tokens = await api.call(endpoints.auth.register, {
        body: { ...values, locale: resolveLocale(i18n.language) },
      });
      await signIn(tokens);
    } catch (caught) {
      setError(errorMessage(t, caught));
    }
  });

  return (
    <Form {...form}>
      <form noValidate className="grid gap-4" onSubmit={(event) => void onSubmit(event)}>
        <TextField
          control={form.control}
          name="firstName"
          label={t('register.firstName')}
          autoComplete="given-name"
        />
        <TextField
          control={form.control}
          name="lastName"
          label={t('register.lastName')}
          autoComplete="family-name"
        />
        <TextField
          control={form.control}
          name="email"
          label={t('register.email')}
          type="email"
          autoComplete="email"
        />
        <TextField
          control={form.control}
          name="password"
          label={t('register.password')}
          type="password"
          autoComplete="new-password"
        />
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <Button type="submit" disabled={form.formState.isSubmitting}>
          {t('register.submit')}
        </Button>
        <Link
          to="/login"
          search={redirect ? { redirect } : {}}
          className="text-center text-sm underline"
        >
          {t('register.hasAccount')}
        </Link>
      </form>
    </Form>
  );
}
