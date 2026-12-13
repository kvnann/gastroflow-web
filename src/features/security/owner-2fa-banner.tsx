import { endpoints } from '@kvnann/gastroflow-contracts';
import { useQueries } from '@tanstack/react-query';
import { Link, useLocation } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { useMemberships } from '@/features/context/use-memberships';
import { useSession } from '@/features/session/use-session';
import { api } from '@/lib/api';
import { daysLeft } from './days-left';

/**
 * Reminds owners without two-factor login of the deadline. The earliest owned business counts,
 * because the backend blocks writes once any owner membership is past its grace period.
 */
export function Owner2faBanner() {
  const { t } = useTranslation('account');
  const session = useSession();
  const { pathname, href } = useLocation();
  const { data: memberships } = useMemberships();
  const ownedIds = (memberships ?? [])
    .filter((membership) => membership.isOwner)
    .map((membership) => membership.business.id);
  const businesses = useQueries({
    queries: ownedIds.map((businessId) => ({
      queryKey: ['business', businessId],
      queryFn: () => api.call(endpoints.businesses.get, { params: { businessId } }),
      staleTime: 5 * 60_000,
    })),
  });

  if (session.status !== 'authenticated' || session.me.twoFactorEnabled) return null;
  const created = businesses.flatMap((query) => (query.data ? [query.data.createdAt] : []));
  if (created.length === 0) return null;
  const left = Math.min(...created.map((createdAt) => daysLeft(createdAt)));

  return (
    <div className="flex flex-wrap items-center gap-3 border-b bg-muted px-5 py-2 text-sm">
      <p>{left > 0 ? t('ownerTwoFactor.banner', { count: left }) : t('ownerTwoFactor.overdue')}</p>
      {pathname === '/account' ? null : (
        <Link
          to="/account"
          search={{ setup2fa: '1', return: href }}
          className="font-medium underline underline-offset-4"
        >
          {t('ownerTwoFactor.action')}
        </Link>
      )}
    </div>
  );
}
