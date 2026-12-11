import type { Me } from '@kvnann/gastroflow-contracts';
import { QueryClient } from '@tanstack/react-query';
import { createMemoryHistory } from '@tanstack/react-router';
import { render, type RenderResult } from '@testing-library/react';
import { afterEach } from 'vitest';
import { cloneElement, StrictMode, type ReactElement, type ReactNode } from 'react';
import { AppProviders } from '@/app-providers';
import { createAppRouter, type AppRouterInstance } from '@/router';
import { failRefresh, okMe, okRefresh, server } from './msw';

export type SessionPreset = 'anonymous' | 'authenticated' | Partial<Me>;

export interface RenderOptions {
  /** Preset API behaviour for session restore; omit to register handlers in the test itself. */
  session?: SessionPreset;
  strict?: boolean;
  /** Initial URL in a memory history; `ui` must then be `<AppRouter />`. */
  route?: string;
  /** Rendered next to `ui` inside the providers, e.g. a probe that drives the session. */
  alongside?: ReactNode;
}

let currentRouter: AppRouterInstance | undefined;

afterEach(() => {
  currentRouter = undefined;
});

/** Path, search and hash of the router rendered by the last `renderWithProviders({ route })`. */
export function location(): string {
  if (!currentRouter) throw new Error('No router rendered; pass `route` to renderWithProviders');
  return currentRouter.state.location.href;
}

function presetHandlers(session: SessionPreset) {
  if (session === 'anonymous') return [failRefresh(401)];
  if (session === 'authenticated') return [okRefresh(), okMe()];
  return [okRefresh(), okMe(session)];
}

/** Renders inside the app providers with a fresh query client and an optional session preset. */
export function renderWithProviders(
  ui: ReactElement,
  options: RenderOptions = {},
): RenderResult & { queryClient: QueryClient } {
  if (options.session) server.use(...presetHandlers(options.session));
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  let content = ui;
  if (options.route !== undefined) {
    currentRouter = createAppRouter({
      history: createMemoryHistory({ initialEntries: [options.route] }),
    });
    content = cloneElement(ui as ReactElement<{ router?: AppRouterInstance }>, {
      router: currentRouter,
    });
  }
  const tree = (
    <AppProviders queryClient={queryClient}>
      {content}
      {options.alongside}
    </AppProviders>
  );
  return { ...render(options.strict ? <StrictMode>{tree}</StrictMode> : tree), queryClient };
}
