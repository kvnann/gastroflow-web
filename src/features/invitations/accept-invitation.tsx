import { ApiError, endpoints } from '@kvnann/gastroflow-contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useRouter } from '@tanstack/react-router';
import { Loader2Icon } from 'lucide-react';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { errorMessage } from '@/features/auth/auth-errors';
import { membershipsQuery } from '@/features/context/use-memberships';
import { writeLastContext } from '@/features/context/resolve-context';
import { useSession } from '@/features/session/use-session';
import { api } from '@/lib/api';
import {
  clearPendingInvite,
  invitePath,
  readPendingInvite,
  writePendingInvite,
} from './pending-invite';

function isNotValidError(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    (error.code === 'NOT_FOUND' || error.code === 'TOKEN_INVALID' || error.code === 'CONFLICT')
  );
}

function Notice({ children, alert }: { children: string; alert?: boolean }) {
  return (
    <p
      role={alert ? 'alert' : undefined}
      className={alert ? 'text-sm text-destructive' : 'text-sm'}
    >
      {children}
    </p>
  );
}

/** Preview and acceptance of an emailed invitation; the token comes from the URL or the stored detour. */
export function AcceptInvitation({ token: fromUrl }: { token: string | undefined }) {
  const { t } = useTranslation(['invitations', 'common', 'app']);
  const session = useSession();
  const router = useRouter();
  const queryClient = useQueryClient();
  const token = fromUrl ?? readPendingInvite() ?? undefined;

  const preview = useQuery({
    queryKey: ['invitations', 'preview', token],
    queryFn: () => api.call(endpoints.invitations.preview, { query: { token: token ?? '' } }),
    enabled: token !== undefined,
    retry: false,
  });

  const accept = useMutation({
    mutationFn: () => api.call(endpoints.invitations.accept, { body: { token: token ?? '' } }),
    onError: (error) => {
      // A stored token would send every landing back here, away from the user's own dashboard.
      if (error instanceof ApiError && error.code === 'INVITATION_EMAIL_MISMATCH') {
        clearPendingInvite();
      }
    },
    onSuccess: async (joined) => {
      clearPendingInvite();
      // The sidebar and guards read the memberships; they must include the new business first.
      await queryClient.query({ ...membershipsQuery, staleTime: 0 });
      const store = joined.stores.find((candidate) => candidate.status === 'active');
      if (!store) {
        await router.navigate({ to: '/dashboard' });
        return;
      }
      const context = { businessId: joined.business.id, storeId: store.id };
      writeLastContext(context);
      await router.navigate({ to: '/b/$businessId/s/$storeId/dashboard', params: context });
    },
  });

  const terminal =
    token === undefined ||
    (preview.isError && isNotValidError(preview.error)) ||
    (preview.isError &&
      preview.error instanceof ApiError &&
      preview.error.code === 'TOKEN_EXPIRED') ||
    preview.data?.expired === true;
  useEffect(() => {
    if (terminal) clearPendingInvite();
  }, [terminal]);

  if (token === undefined || (preview.isError && isNotValidError(preview.error))) {
    return <Notice>{t('invitations:accept.notFound')}</Notice>;
  }
  if (preview.isError) {
    if (preview.error instanceof ApiError && preview.error.code === 'TOKEN_EXPIRED') {
      return <Notice>{t('invitations:accept.expired')}</Notice>;
    }
    return (
      <div className="grid gap-3">
        <Notice alert>{errorMessage(t, preview.error)}</Notice>
        <Button variant="outline" onClick={() => void preview.refetch()}>
          {t('common:retry')}
        </Button>
      </div>
    );
  }
  if (!preview.data || session.status === 'loading') {
    return (
      <div role="status" aria-label={t('common:loading')} className="grid place-items-center py-4">
        <Loader2Icon aria-hidden className="size-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const { businessName, inviterName, emailMasked, expired } = preview.data;
  if (expired) return <Notice>{t('invitations:accept.expired')}</Notice>;

  const summary = (
    <div className="grid gap-1 text-sm">
      <p>{t('invitations:accept.summary', { inviterName, businessName })}</p>
      <p className="font-medium">{t('invitations:accept.forEmail', { email: emailMasked })}</p>
    </div>
  );

  if (session.status !== 'authenticated') {
    const redirect = invitePath(token);
    const remember = () => {
      writePendingInvite(token);
    };
    return (
      <>
        {summary}
        <p className="text-sm text-muted-foreground">{t('invitations:accept.signInFirst')}</p>
        <div className="grid gap-2">
          <Button asChild>
            <Link to="/login" search={{ redirect }} onClick={remember}>
              {t('invitations:accept.logIn')}
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/register" search={{ redirect }} onClick={remember}>
              {t('invitations:accept.register')}
            </Link>
          </Button>
        </div>
      </>
    );
  }

  const mismatch =
    accept.error instanceof ApiError && accept.error.code === 'INVITATION_EMAIL_MISMATCH';
  if (mismatch) {
    return (
      <>
        <Notice alert>{t('invitations:accept.wrongAccount', { email: emailMasked })}</Notice>
        <Button
          onClick={() => {
            // Sign-out clears the stored invitation, so it is stored again once that is done.
            void session.signOut().then(() => {
              writePendingInvite(token);
            });
          }}
        >
          {t('invitations:accept.switchAccount')}
        </Button>
        <Button asChild variant="outline">
          <Link to="/dashboard">{t('app:invitationAccept.continueToDashboard')}</Link>
        </Button>
      </>
    );
  }

  return (
    <>
      {summary}
      {accept.isError ? <Notice alert>{errorMessage(t, accept.error)}</Notice> : null}
      <Button
        disabled={accept.isPending}
        onClick={() => {
          accept.mutate();
        }}
      >
        {t('invitations:accept.action')}
      </Button>
    </>
  );
}
