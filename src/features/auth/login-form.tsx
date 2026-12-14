import {
  ApiError,
  endpoints,
  loginRequestSchema,
  totpCodeSchema,
} from '@kvnann/gastroflow-contracts';
import { Link, useSearch } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Form } from '@/components/ui/form';
import { useSession } from '@/features/session/use-session';
import { api } from '@/lib/api';
import { logoutSettled } from '@/lib/pending-logout';
import { errorMessage } from './auth-errors';
import { authMessages } from './auth-validation';

import { TextField } from '@/lib/form/text-field';
import { useZodForm } from '@/lib/form/use-zod-form';

const credentialsSchema = loginRequestSchema.pick({ email: true, password: true });
const totpSchema = z.object({ totpCode: totpCodeSchema });

interface Credentials {
  email: string;
  password: string;
}

type Attempt = (body: Credentials & { totpCode?: string }) => Promise<void>;

function CredentialsStep({
  initialEmail,
  onSubmit,
  error,
}: {
  initialEmail: string;
  onSubmit: Attempt;
  error: string | null;
}) {
  const { t } = useTranslation('auth');
  const redirect = useSearch({ strict: false }).redirect;
  const form = useZodForm(credentialsSchema, { email: initialEmail, password: '' });
  return (
    <Form {...form}>
      <form
        noValidate
        className="grid gap-4"
        onSubmit={(event) => void form.handleSubmit(onSubmit)(event)}
      >
        <TextField
          control={form.control}
          name="email"
          label={t('login.email')}
          type="email"
          autoComplete="username"
        />
        <TextField
          control={form.control}
          name="password"
          label={t('login.password')}
          type="password"
          autoComplete="current-password"
        />
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <Button type="submit" disabled={form.formState.isSubmitting}>
          {t('login.submit')}
        </Button>
        <div className="grid gap-1 text-center text-sm">
          <Link to="/forgot-password" className="underline">
            {t('login.forgot')}
          </Link>
          <Link to="/register" search={redirect ? { redirect } : {}} className="underline">
            {t('login.noAccount')}
          </Link>
        </div>
      </form>
    </Form>
  );
}

function TotpStep({
  credentials,
  onSubmit,
  onBack,
  error,
}: {
  credentials: Credentials;
  onSubmit: Attempt;
  onBack: () => void;
  error: string | null;
}) {
  const { t } = useTranslation(['auth', 'common']);
  const form = useZodForm(totpSchema, { totpCode: '' }, authMessages);
  const { setFocus } = form;
  // The submit button that had focus is gone; the code field is where the user continues.
  useEffect(() => {
    setFocus('totpCode');
  }, [setFocus]);
  return (
    <Form {...form}>
      <form
        noValidate
        className="grid gap-4"
        onSubmit={(event) =>
          void form.handleSubmit(({ totpCode }) => onSubmit({ ...credentials, totpCode }))(event)
        }
      >
        <p className="text-sm text-muted-foreground">{t('auth:totp.prompt')}</p>
        <TextField
          control={form.control}
          name="totpCode"
          label={t('auth:totp.label')}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
        />
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <Button type="submit" disabled={form.formState.isSubmitting}>
          {t('auth:login.submit')}
        </Button>
        <Button type="button" variant="ghost" onClick={onBack}>
          {t('common:back')}
        </Button>
      </form>
    </Form>
  );
}

/** Email and password sign-in with an optional authenticator code step. */
export function LoginForm() {
  const { t } = useTranslation();
  const { signIn } = useSession();
  // Held in component state only, so the password is never written to storage.
  const [pending, setPending] = useState<Credentials | null>(null);
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);

  const attempt: Attempt = async (body) => {
    setError(null);
    try {
      await logoutSettled();
      await signIn(await api.call(endpoints.auth.login, { body }));
    } catch (caught) {
      if (caught instanceof ApiError && caught.code === 'TOTP_REQUIRED' && !body.totpCode) {
        setPending({ email: body.email, password: body.password });
        return;
      }
      setError(errorMessage(t, caught));
    }
  };

  if (pending) {
    return (
      <TotpStep
        credentials={pending}
        onSubmit={attempt}
        error={error}
        onBack={() => {
          setEmail(pending.email);
          setPending(null);
          setError(null);
        }}
      />
    );
  }
  return <CredentialsStep initialEmail={email} onSubmit={attempt} error={error} />;
}
