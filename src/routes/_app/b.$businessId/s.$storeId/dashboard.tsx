import { todayIn } from '@kvnann/gastroflow-domain';
import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { PageHeading } from '@/components/page-heading';
import { useAccess } from '@/features/access/use-access';
import { ClockedInCard } from '@/features/dashboard/clocked-in-card';
import { OpenShiftsCard } from '@/features/dashboard/open-shifts-card';
import { OpenAvailabilityCard } from '@/features/dashboard/open-availability-card';
import { PendingAbsencesCard } from '@/features/dashboard/pending-absences-card';
import { PendingClaimsCard } from '@/features/dashboard/pending-claims-card';
import { TodayShiftsCard } from '@/features/dashboard/today-shifts-card';
import { useSession } from '@/features/session/use-session';
import { storeQuery } from '@/features/stores/use-store-queries';

export const Route = createFileRoute('/_app/b/$businessId/s/$storeId/dashboard')({
  staticData: { titleKey: 'nav:dashboard' },
  component: DashboardPage,
});

function DashboardPage() {
  const { t } = useTranslation('home');
  const session = useSession();
  const { businessId, storeId } = Route.useParams();
  const access = useAccess();
  const { data: store } = useQuery(storeQuery(businessId, storeId));
  if (session.status !== 'authenticated') return null;
  // The store's own day, not the browser's: shifts after local midnight belong to the next day.
  const today = store ? todayIn(store.timezone) : undefined;
  return (
    <div className="grid gap-4 p-5">
      <PageHeading>{t('greeting', { firstName: session.me.firstName })}</PageHeading>
      {today && (
        <div className="grid gap-4 lg:grid-cols-3">
          <TodayShiftsCard businessId={businessId} storeId={storeId} today={today} />
          <OpenShiftsCard businessId={businessId} storeId={storeId} today={today} />
          {access.ready && access.can('shifts', 'edit') && (
            <PendingClaimsCard businessId={businessId} storeId={storeId} />
          )}
          {access.ready && access.can('availability', 'view') && (
            <OpenAvailabilityCard businessId={businessId} storeId={storeId} />
          )}
          {access.ready && access.can('absences', 'edit') && (
            <PendingAbsencesCard businessId={businessId} storeId={storeId} />
          )}
          {access.ready && access.can('time_tracking', 'view') && (
            <ClockedInCard businessId={businessId} storeId={storeId} />
          )}
        </div>
      )}
    </div>
  );
}
