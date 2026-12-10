import { createRouter, RouterProvider, type RouterHistory } from '@tanstack/react-router';
import { useState } from 'react';
import { parseSearch, stringifySearch } from '@/features/auth/search';
import { routeTree } from './routeTree.gen';

export function createAppRouter({ history }: { history?: RouterHistory } = {}) {
  return createRouter({ routeTree, parseSearch, stringifySearch, ...(history ? { history } : {}) });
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
  return <RouterProvider router={router ?? fallback} />;
}
