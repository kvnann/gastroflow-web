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
  const { status } = useSession();
  const router = useRouter();
  const target = safeRedirect(redirect);
  useEffect(() => {
    if (status === 'authenticated') router.history.replace(target);
  }, [status, target, router]);
  return status === 'anonymous' ? children : <FullPageSpinner />;
}
