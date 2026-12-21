import { createFileRoute } from '@tanstack/react-router';
import { monthSearch } from '@/features/time-tracking/search';
import { WorkerMonth } from '@/features/time-tracking/worker-month';

export const Route = createFileRoute(
  '/_app/b/$businessId/s/$storeId/time-tracking/workers/$memberId',
)({
  staticData: { titleKey: 'nav:timeTracking' },
  validateSearch: monthSearch,
  component: WorkerPage,
});

function WorkerPage() {
  const { businessId, storeId, memberId } = Route.useParams();
  const { month } = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <WorkerMonth
      businessId={businessId}
      storeId={storeId}
      memberId={memberId}
      month={month}
      onMonthChange={(next) => {
        void navigate({ search: { month: next }, replace: true });
      }}
    />
  );
}
