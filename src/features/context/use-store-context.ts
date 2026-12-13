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
  return data ? resolveContext(data, readLastContext()) : null;
}
