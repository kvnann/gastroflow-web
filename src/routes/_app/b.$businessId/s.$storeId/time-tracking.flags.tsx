import { createFileRoute } from '@tanstack/react-router';
import { FlagsView } from '@/features/time-tracking/flags-view';
import { rangeSearch } from '@/features/time-tracking/search';

export const Route = createFileRoute('/_app/b/$businessId/s/$storeId/time-tracking/flags')({
  staticData: { titleKey: 'nav:timeTracking' },
  validateSearch: rangeSearch,
  component: FlagsPage,
});

function FlagsPage() {
  const { businessId, storeId } = Route.useParams();
  const { from, to } = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <FlagsView
      businessId={businessId}
      storeId={storeId}
      from={from}
      to={to}
      onRangeChange={(range) => {
        void navigate({ search: range, replace: true });
      }}
    />
  );
}
