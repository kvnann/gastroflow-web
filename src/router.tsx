import { createRouter, RouterProvider, type RouterHistory } from '@tanstack/react-router';
import { useState } from 'react';
import { routeTree } from './routeTree.gen';

export function createAppRouter({ history }: { history?: RouterHistory } = {}) {
  return createRouter({ routeTree, ...(history ? { history } : {}) });
}

export type AppRouterInstance = ReturnType<typeof createAppRouter>;

declare module '@tanstack/react-router' {
  interface Register {
    router: AppRouterInstance;
  }
}

/** Renders the route tree; tests pass a router built on a memory history. */
export function AppRouter({ router }: { router?: AppRouterInstance }) {
  const [fallback] = useState(() => router ?? createAppRouter());
  return <RouterProvider router={router ?? fallback} />;
}
