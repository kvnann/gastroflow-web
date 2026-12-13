import { ApiError, endpoints } from '@kvnann/gastroflow-contracts';
import { Link } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PageHeading } from '@/components/page-heading';
import { Button } from '@/components/ui/button';
import { useSession } from '@/features/session/use-session';
import { api } from '@/lib/api';
import { errorMessage } from './auth-errors';

// The token is single use: a second request would report failure for a link that just worked.
// A plain map survives remounts and query-cache clears (a failed session restore clears the cache).
const attempts = new Map<string, Promise<void>>();

function verifyOnce(token: string): Promise<void> {
  let attempt = attempts.get(token);
  if (!attempt) {
    attempt = api
      .call(endpoints.auth.verifyEmail, { body: { token } })
      .then(() => undefined)
      .catch((error: unknown) => {
        // A definite token verdict stays cached; anything else (network, server) may be retried.
        const definite =
          error instanceof ApiError &&
          (error.code === 'TOKEN_EXPIRED' || error.code === 'TOKEN_INVALID');
        if (!definite) attempts.delete(token);
        throw error;
      });
    attempts.set(token, attempt);
  }
  return attempt;
}

type Outcome =
  { status: 'verifying' } | { status: 'success' } | { status: 'failed'; error: unknown };

/** Consumes the emailed verification token exactly once, even when React mounts the view twice. */
export function VerifyEmailView({ token }: { token: string | undefined }) {
  const { t } = useTranslation('auth');
  const session = useSession();
  const [outcome, setOutcome] = useState<Outcome>(
    token
      ? { status: 'verifying' }
      : { status: 'failed', error: new ApiError(400, 'TOKEN_INVALID') },
  );

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    verifyOnce(token).then(
      () => {
        if (!cancelled) setOutcome({ status: 'success' });
      },
      (error: unknown) => {
        if (!cancelled) setOutcome({ status: 'failed', error });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [token]);

  const refreshed = useRef(false);
  const needsRefresh =
    outcome.status === 'success' && session.status === 'authenticated' && !session.me.emailVerified;
  const { refreshMe } = session;
  useEffect(() => {
    if (needsRefresh && !refreshed.current) {
      refreshed.current = true;
      void refreshMe();
    }
  }, [needsRefresh, refreshMe]);

  if (outcome.status === 'success') {
    return (
      <>
        <PageHeading>{t('verify.success')}</PageHeading>
        <Button asChild>
          <Link to={session.status === 'authenticated' ? '/dashboard' : '/login'}>
            {t('verify.continue')}
          </Link>
        </Button>
      </>
    );
  }
  if (outcome.status === 'failed') {
    const code = outcome.error instanceof ApiError ? outcome.error.code : undefined;
    const specific = code === 'TOKEN_EXPIRED' || code === 'TOKEN_INVALID';
    return (
      <PageHeading role="alert" className="text-destructive">
        {specific ? errorMessage(t, outcome.error) : t('verify.failed')}
      </PageHeading>
    );
  }
  return <PageHeading>{t('verify.verifying')}</PageHeading>;
}
