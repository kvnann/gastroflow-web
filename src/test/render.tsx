import type { Me } from '@kvnann/gastroflow-contracts';
import { QueryClient } from '@tanstack/react-query';
import { render, type RenderResult } from '@testing-library/react';
import { StrictMode, type ReactElement } from 'react';
import { AppProviders } from '@/app-providers';
import { failRefresh, okMe, okRefresh, pendingRefresh, server } from './msw';

export type SessionPreset = 'loading' | 'anonymous' | 'authenticated' | Partial<Me>;

export interface RenderOptions {
  /** Preset API behaviour for session restore; omit to register handlers in the test itself. */
  session?: SessionPreset;
  strict?: boolean;
}

function presetHandlers(session: SessionPreset) {
  if (session === 'loading') return [pendingRefresh()];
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
  const tree = <AppProviders queryClient={queryClient}>{ui}</AppProviders>;
  return { ...render(options.strict ? <StrictMode>{tree}</StrictMode> : tree), queryClient };
}
