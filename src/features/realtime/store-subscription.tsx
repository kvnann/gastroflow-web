import { useEffect } from 'react';
import { useStoreContext } from '@/features/context/use-store-context';
import { useRealtime } from './realtime-context';

/** Keeps the connection subscribed to the store the user is working in; renders nothing. */
export function StoreSubscription() {
  const realtime = useRealtime();
  const context = useStoreContext();
  const businessId = context?.businessId;
  const storeId = context?.storeId;
  useEffect(() => {
    if (!realtime || !businessId || !storeId) return;
    return realtime.subscribeStore({ businessId, storeId });
  }, [realtime, businessId, storeId]);
  return null;
}
