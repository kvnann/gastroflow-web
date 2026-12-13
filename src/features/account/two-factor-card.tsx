import { endpoints, twoFactorEnableRequestSchema, type Me } from '@kvnann/gastroflow-contracts';
import QRCode from 'qrcode';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Form } from '@/components/ui/form';
import { errorMessage } from '@/features/auth/auth-errors';
import { authMessages } from '@/features/auth/auth-validation';
import { TextField } from '@/lib/form/text-field';
import { useZodForm } from '@/lib/form/use-zod-form';
import { useSession } from '@/features/session/use-session';
import { api } from '@/lib/api';

interface Enrolment {
  secret: string;
  qrDataUrl: string;
}

function ConfirmationForm({
  submitLabel,
  onSubmit,
  onCancel,
  error,
}: {
  submitLabel: string;
  onSubmit: (values: { code: string; password: string }) => Promise<void>;
  onCancel?: () => void;
  error: string | null;
}) {
  const { t } = useTranslation(['auth', 'common']);
  const form = useZodForm(twoFactorEnableRequestSchema, { code: '', password: '' }, authMessages);
  return (
    <Form {...form}>
      <form
        noValidate
        className="grid max-w-sm gap-4"
        onSubmit={(event) => void form.handleSubmit(onSubmit)(event)}
      >
        <TextField
          control={form.control}
          name="code"
          label={t('auth:totp.label')}
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
        />
        <TextField
          control={form.control}
          name="password"
          label={t('auth:totp.currentPassword')}
          type="password"
          autoComplete="current-password"
        />
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <div className="flex gap-2">
          <Button type="submit" disabled={form.formState.isSubmitting}>
            {submitLabel}
          </Button>
          {onCancel ? (
            <Button type="button" variant="ghost" onClick={onCancel}>
              {t('common:cancel')}
            </Button>
          ) : null}
        </div>
      </form>
    </Form>
  );
}

/** Turns authenticator-app login on or off; the secret lives only in component state. */
export function TwoFactorCard({ me }: { me: Me }) {
  const { t } = useTranslation(['auth', 'account', 'common']);
  const { applyMe, refreshMe } = useSession();
  const starting = useRef(false);
  const [enrolment, setEnrolment] = useState<Enrolment | null>(null);
  const [startPending, setStartPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const start = async (): Promise<void> => {
    // A ref, because two clicks can land before the disabled state renders.
    if (starting.current) return;
    starting.current = true;
    setError(null);
    setStartPending(true);
    try {
      const setup = await api.call(endpoints.auth.twoFactorSetup);
      // Rendered locally: the otpauth URL carries the secret and goes nowhere else.
      const qrDataUrl = await QRCode.toDataURL(setup.otpauthUrl);
      setEnrolment({ secret: setup.secret, qrDataUrl });
    } catch (caught) {
      setError(errorMessage(t, caught));
    } finally {
      starting.current = false;
      setStartPending(false);
    }
  };

  const cancel = (): void => {
    setEnrolment(null);
    setError(null);
  };

  const enable = async (body: { code: string; password: string }): Promise<void> => {
    setError(null);
    try {
      await api.call(endpoints.auth.twoFactorEnable, { body });
    } catch (caught) {
      setError(errorMessage(t, caught));
      return;
    }
    setEnrolment(null);
    toast.success(t('auth:totp.enabledNotice'));
    // The outcome is known; the refetch only picks up anything else that changed.
    applyMe({ ...me, twoFactorEnabled: true });
    await refreshMe();
  };

  const disable = async (body: { code: string; password: string }): Promise<void> => {
    setError(null);
    try {
      await api.call(endpoints.auth.twoFactorDisable, { body });
    } catch (caught) {
      setError(errorMessage(t, caught));
      return;
    }
    toast.success(t('auth:totp.disabledNotice'));
    applyMe({ ...me, twoFactorEnabled: false });
    await refreshMe();
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('account:twoFactor.title')}</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        <p className="text-sm">
          {me.twoFactorEnabled ? t('auth:totp.statusOn') : t('auth:totp.statusOff')}
        </p>
        {me.twoFactorEnabled ? (
          <>
            <p className="text-sm text-muted-foreground">{t('auth:totp.prompt')}</p>
            <ConfirmationForm
              submitLabel={t('auth:totp.disable')}
              onSubmit={disable}
              error={error}
            />
          </>
        ) : !me.emailVerified ? (
          <p className="text-sm text-muted-foreground">{t('auth:totp.verifyEmailFirst')}</p>
        ) : enrolment ? (
          <div className="grid gap-4">
            <h3 className="font-medium">{t('auth:totp.setupTitle')}</h3>
            <p className="text-sm text-muted-foreground">{t('auth:totp.setupInstructions')}</p>
            <img
              src={enrolment.qrDataUrl}
              alt={t('auth:totp.qrAlt')}
              className="size-44 rounded-md border bg-white p-2"
            />
            <p className="text-sm">{t('auth:totp.manualKey')}</p>
            <code className="w-fit rounded bg-muted px-2 py-1 text-sm break-all">
              {enrolment.secret}
            </code>
            <ConfirmationForm
              submitLabel={t('auth:totp.enable')}
              onSubmit={enable}
              onCancel={cancel}
              error={error}
            />
          </div>
        ) : (
          <>
            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
            <Button
              type="button"
              className="justify-self-start"
              disabled={startPending}
              onClick={() => void start()}
            >
              {t('auth:totp.start')}
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  );
}
