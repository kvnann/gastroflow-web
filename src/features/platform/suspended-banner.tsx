import { ApiError } from '@kvnann/gastroflow-contracts';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { membershipsQuery, useMemberships } from '@/features/context/use-memberships';
import { useStoreContext } from '@/features/context/use-store-context';

/**
 * Tells members that the business they work in is suspended. A write refused with
 * BUSINESS_SUSPENDED reloads the memberships, so the banner appears without a page reload.
 */
export function SuspendedBanner() {
  const { t } = useTranslation('business');
  const queryClient = useQueryClient();
  const context = useStoreContext();
  const { data: memberships } = useMemberships();

  useEffect(
    () =>
      queryClient.getMutationCache().subscribe((event) => {
        if (
          event.type === 'updated' &&
          event.action.type === 'error' &&
          event.action.error instanceof ApiError &&
          event.action.error.code === 'BUSINESS_SUSPENDED'
        ) {
          void queryClient.invalidateQueries({ queryKey: membershipsQuery.queryKey });
        }
      }),
    [queryClient],
  );

  const suspended = memberships?.some(
    (membership) =>
      membership.business.id === context?.businessId && membership.business.status === 'suspended',
  );
  if (!suspended) return null;
  return (
    <div role="status" className="border-b bg-destructive/10 px-5 py-2 text-sm">
      {t('suspendedNotice')}
    </div>
  );
}
