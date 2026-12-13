import { createFileRoute, Outlet, useRouter } from '@tanstack/react-router';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { useGuardsReady } from '@/features/access/guards-ready';
import { FullPageSpinner } from '@/features/auth/full-page-spinner';
import { SuspendedBanner } from '@/features/platform/suspended-banner';
import { Owner2faBanner } from '@/features/security/owner-2fa-banner';
import { AppShell } from '@/features/shell/app-shell';
import { useSession } from '@/features/session/use-session';
import { sessionEvents } from '@/lib/session-events';

export const Route = createFileRoute('/_app')({ component: AppLayout });

function AppLayout() {
  const { t } = useTranslation('common');
  const session = useSession();
  const router = useRouter();
  const guardsReady = useGuardsReady();
  const { status } = session;
  const signedOut = session.status === 'anonymous' && session.reason === 'signedOut';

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
        // A user-initiated sign-out must not hand the next person this user's last page.
        search: signedOut ? {} : { redirect: router.state.location.href },
        replace: true,
      });
    }
  }, [status, signedOut, router]);

  if (status !== 'authenticated' || !guardsReady) return <FullPageSpinner />;
  return (
    <AppShell>
      <SuspendedBanner />
      <Owner2faBanner />
      <Outlet />
    </AppShell>
  );
}
