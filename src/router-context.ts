import type { QueryClient } from '@tanstack/react-query';
import type { SessionValue } from '@/features/session/use-session';

/** Passed to every route's `beforeLoad`, so guards can read the session and cached API data. */
export interface RouterContext {
  queryClient: QueryClient;
  session: SessionValue;
}
