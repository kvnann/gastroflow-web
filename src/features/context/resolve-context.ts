import type { Membership } from '@kvnann/gastroflow-contracts';
import { z } from 'zod';

/** The business and store the dashboard is currently scoped to. */
export interface StoreContext {
  businessId: string;
  storeId: string;
}

const STORAGE_KEY = 'gf.lastContext';

const storedContextSchema = z.object({ businessId: z.string().min(1), storeId: z.string().min(1) });

/** Reads the last visited context; anything missing or malformed counts as none. */
export function readLastContext(): StoreContext | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return null;
    const parsed = storedContextSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** Remembers the context for the next visit; storage that is unavailable is ignored. */
export function writeLastContext(context: StoreContext): void {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ businessId: context.businessId, storeId: context.storeId }),
    );
  } catch {
    // The context then falls back to the first membership on the next visit.
  }
}

function hasActiveStore(memberships: readonly Membership[], context: StoreContext): boolean {
  return memberships.some(
    (membership) =>
      membership.business.id === context.businessId &&
      membership.stores.some((store) => store.id === context.storeId && store.status === 'active'),
  );
}

/**
 * Picks the context to open: the last one while the user still has access to that store,
 * otherwise the first active store of the first membership, otherwise null (onboarding).
 */
export function resolveContext(
  memberships: readonly Membership[],
  last: StoreContext | null,
): StoreContext | null {
  if (last && hasActiveStore(memberships, last)) {
    return { businessId: last.businessId, storeId: last.storeId };
  }
  for (const membership of memberships) {
    const store = membership.stores.find((candidate) => candidate.status === 'active');
    if (store) return { businessId: membership.business.id, storeId: store.id };
  }
  return null;
}
