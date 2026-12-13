import { useQueryClient } from '@tanstack/react-query';
import { createRouter, RouterProvider, type RouterHistory } from '@tanstack/react-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { GuardsReadyContext } from '@/features/access/guards-ready';
import { parseSearch, stringifySearch } from '@/features/auth/search';
import { useOwner2faRedirect } from '@/features/security/handle-owner-2fa';
import { useSession } from '@/features/session/use-session';
import type { RouterContext } from './router-context';
import { routeTree } from './routeTree.gen';

export function createAppRouter({ history }: { history?: RouterHistory } = {}) {
  return createRouter({
    routeTree,
    parseSearch,
    stringifySearch,
    // The live session and query client are supplied by `AppRouter`, which renders below the providers.
    context: {} as RouterContext,
    ...(history ? { history } : {}),
  });
}

export type AppRouterInstance = ReturnType<typeof createAppRouter>;

declare module '@tanstack/react-router' {
  interface Register {
    router: AppRouterInstance;
  }
  interface StaticDataRouteOption {
    /** i18n key of the page name shown in the document title. */
    titleKey?: string;
  }
}

/** Renders the route tree; tests pass a router built on a memory history. */
export function AppRouter({ router }: { router?: AppRouterInstance }) {
  const [fallback] = useState(() => router ?? createAppRouter());
  const active = router ?? fallback;
  useOwner2faRedirect(active);
  const queryClient = useQueryClient();
  const session = useSession();
  // Guards read the session, so they run again whenever the signed-in identity changes. A page
  // may only render once they have run for the signed-in user; before that they let everything pass.
  const userId = session.status === 'authenticated' ? session.me.id : null;
  const identity = userId ?? session.status;
  const [guardedFor, setGuardedFor] = useState<string | null>(null);
  const previous = useRef(identity);
  useEffect(() => {
    if (userId !== null) {
      let current = true;
      const done = () => {
        if (current) setGuardedFor(userId);
      };
      void active.invalidate().then(done, done);
      return () => {
        current = false;
      };
    }
    if (previous.current !== identity) void active.invalidate();
    previous.current = identity;
    return undefined;
  }, [active, identity, userId]);
  const guardsReady = userId === null || guardedFor === userId;
  const context = useMemo<RouterContext>(() => ({ queryClient, session }), [queryClient, session]);

  return (
    <GuardsReadyContext value={guardsReady}>
      <RouterProvider router={active} context={context} />
    </GuardsReadyContext>
  );
}
