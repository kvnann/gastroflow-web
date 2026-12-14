import { useRouter } from '@tanstack/react-router';
import { useEffect, type ReactNode } from 'react';
import { useSession } from '@/features/session/use-session';
import { FullPageSpinner } from './full-page-spinner';
import { safeRedirect } from './safe-redirect';

/** Shows its children to anonymous visitors and sends signed-in users to the redirect target. */
export function RedirectIfAuthenticated({
  redirect,
  children,
}: {
  redirect: string | undefined;
  children: ReactNode;
}) {
  const session = useSession();
  const { status } = session;
  const router = useRouter();
  // The redirect remembers the page of the user whose session expired; someone else signing in
  // does not get that page.
  const sameUser =
    session.status !== 'authenticated' ||
    session.expiredUserId === null ||
    session.me.id === session.expiredUserId;
  const target = safeRedirect(sameUser ? redirect : undefined);
  useEffect(() => {
    if (status === 'authenticated') router.history.replace(target);
  }, [status, target, router]);
  return status === 'anonymous' ? children : <FullPageSpinner />;
}
