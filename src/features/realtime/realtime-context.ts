import { createContext, useContext } from 'react';
import type { Realtime } from '@/lib/realtime';

/** What components may do with the signed-in user's connection. */
export type RealtimeHandle = Pick<Realtime, 'subscribeStore'>;

/** Null outside the provider. */
export const RealtimeContext = createContext<RealtimeHandle | null>(null);

export function useRealtime(): RealtimeHandle | null {
  return useContext(RealtimeContext);
}
