import { ApiError } from '@kvnann/gastroflow-contracts';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import type { AppRouterInstance } from '@/router';

/**
 * Sends the owner to the two-factor setup when a write was refused for the lack of it, keeping
 * the page they came from so the setup can return there. Returns whether the error was handled.
 */
export function handleOwner2fa(
  error: unknown,
  router: Pick<AppRouterInstance, 'navigate' | 'state'>,
): boolean {
  if (!(error instanceof ApiError) || error.code !== 'OWNER_2FA_REQUIRED') return false;
  const { pathname, href, search } = router.state.location;
  if (pathname !== '/account') {
    void router.navigate({ to: '/account', search: { setup2fa: '1', return: href } });
  } else if ((search as { setup2fa?: string }).setup2fa !== '1') {
    // The explanation only shows with the flag; replacing keeps the back button useful.
    void router.navigate({ to: '/account', search: { ...search, setup2fa: '1' }, replace: true });
  }
  return true;
}

/** Applies `handleOwner2fa` to every failing mutation of the app. */
export function useOwner2faRedirect(router: AppRouterInstance): void {
  const queryClient = useQueryClient();
  useEffect(
    () =>
      queryClient.getMutationCache().subscribe((event) => {
        if (event.type === 'updated' && event.action.type === 'error') {
          handleOwner2fa(event.action.error, router);
        }
      }),
    [queryClient, router],
  );
}
