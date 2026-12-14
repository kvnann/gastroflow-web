import type { QueryClient } from '@tanstack/react-query';

/** Shared by every shift write of a store, so "is anything in flight" is one lookup. */
export function shiftWriteKey(businessId: string, storeId: string) {
  return ['shifts-write', businessId, storeId] as const;
}

/** True while a create, update or delete of the store's shifts is waiting for the server. */
export function shiftWritesInFlight(
  queryClient: QueryClient,
  businessId: string,
  storeId: string,
): boolean {
  return queryClient.isMutating({ mutationKey: shiftWriteKey(businessId, storeId) }) > 0;
}

const shiftKinds = ['shifts', 'open-shifts'] as const;

/**
 * Refetches the plan and open-shift queries of a store, unless a write is in flight: a refetch
 * then would replace the optimistic state of the other writes. The last write to settle asks for
 * the refetch itself (see `settleShiftWrite`).
 */
export function invalidateShiftQueries(
  queryClient: QueryClient,
  businessId: string,
  storeId: string,
  predicate?: (queryKey: readonly unknown[]) => boolean,
): void {
  if (shiftWritesInFlight(queryClient, businessId, storeId)) return;
  for (const kind of shiftKinds) {
    void queryClient.invalidateQueries({
      queryKey: [businessId, storeId, kind],
      ...(predicate ? { predicate: (query) => predicate(query.queryKey) } : {}),
    });
  }
}

/**
 * Called from `onSettled` of a shift write, where the write still counts as in flight: the one
 * that finds itself alone refetches once for everything that was held back meanwhile.
 */
export function settleShiftWrite(
  queryClient: QueryClient,
  businessId: string,
  storeId: string,
): void {
  const running = queryClient.isMutating({ mutationKey: shiftWriteKey(businessId, storeId) });
  if (running > 1) return;
  for (const kind of shiftKinds) {
    void queryClient.invalidateQueries({ queryKey: [businessId, storeId, kind] });
  }
}
