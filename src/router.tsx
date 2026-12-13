import { useQueryClient } from '@tanstack/react-query';
import { createRouter, RouterProvider, type RouterHistory } from '@tanstack/react-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { parseSearch, stringifySearch } from '@/features/auth/search';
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
  const queryClient = useQueryClient();
  const session = useSession();
  const context = useMemo<RouterContext>(() => ({ queryClient, session }), [queryClient, session]);

  // Guards read the session, so they run again whenever the signed-in identity changes.
  const identity = session.status === 'authenticated' ? session.me.id : session.status;
  const previous = useRef(identity);
  useEffect(() => {
    if (previous.current === identity) return;
    previous.current = identity;
    void active.invalidate();
  }, [active, identity]);

  return <RouterProvider router={active} context={context} />;
}
