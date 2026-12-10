import { createFileRoute, Outlet, useRouter } from '@tanstack/react-router';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { FullPageSpinner } from '@/features/auth/full-page-spinner';
import { useSession } from '@/features/session/use-session';
import { sessionEvents } from '@/lib/session-events';

export const Route = createFileRoute('/_app')({ component: AppLayout });

function AppLayout() {
  const { t } = useTranslation('common');
  const session = useSession();
  const router = useRouter();
  const { status } = session;

  // A failed restore for a visitor who never signed in also raises `expired`; only a real
  // session loss deserves the notice.
  const wasAuthenticated = useRef(false);
  useEffect(() => {
    wasAuthenticated.current = status === 'authenticated';
  }, [status]);
  useEffect(
    () =>
      sessionEvents.on('expired', () => {
        if (!wasAuthenticated.current) return;
        // A fixed id collapses repeated expiry events into one toast.
        toast(t('sessionExpired'), { id: 'session-expired' });
      }),
    [t],
  );

  useEffect(() => {
    // Read once when the session ends: the location is still the page the user was on, and
    // running only on the status change avoids nesting the redirect into itself.
    if (status === 'anonymous') {
      void router.navigate({
        to: '/login',
        search: { redirect: router.state.location.href },
        replace: true,
      });
    }
  }, [status, router]);

  if (status !== 'authenticated') return <FullPageSpinner />;
  return <Outlet />;
}
