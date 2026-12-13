import { useParams } from '@tanstack/react-router';
import { readLastContext, resolveContext, type StoreContext } from './resolve-context';
import { useMemberships } from './use-memberships';

/**
 * The business and store the user is working in: the page's URL on a store page, otherwise
 * the context a landing would open. Null while memberships load or when there is none.
 */
export function useStoreContext(): StoreContext | null {
  const { businessId, storeId } = useParams({ strict: false });
  const { data } = useMemberships();
  if (businessId && storeId) return { businessId, storeId };
  if (!data) return null;
  if (businessId) {
    // A business page without a store (e.g. the stores list) stays in that business.
    const inBusiness = data.filter((membership) => membership.business.id === businessId);
    const resolved = resolveContext(inBusiness, readLastContext());
    if (resolved) return resolved;
  }
  return resolveContext(data, readLastContext());
}
