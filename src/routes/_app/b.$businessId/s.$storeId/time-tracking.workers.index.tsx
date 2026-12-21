import { createFileRoute } from '@tanstack/react-router';
import { monthSearch } from '@/features/time-tracking/search';
import { WorkersOverview } from '@/features/time-tracking/workers-overview';

export const Route = createFileRoute('/_app/b/$businessId/s/$storeId/time-tracking/workers/')({
  staticData: { titleKey: 'nav:timeTracking' },
  validateSearch: monthSearch,
  component: WorkersPage,
});

function WorkersPage() {
  const { businessId, storeId } = Route.useParams();
  const { month } = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <WorkersOverview
      businessId={businessId}
      storeId={storeId}
      month={month}
      onMonthChange={(next) => {
        void navigate({ search: { month: next }, replace: true });
      }}
    />
  );
}
