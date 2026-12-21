import { createFileRoute } from '@tanstack/react-router';
import { DayView } from '@/features/time-tracking/day-view';
import { daySearch } from '@/features/time-tracking/search';

export const Route = createFileRoute('/_app/b/$businessId/s/$storeId/time-tracking/day')({
  staticData: { titleKey: 'nav:timeTracking' },
  validateSearch: daySearch,
  component: DayPage,
});

function DayPage() {
  const { businessId, storeId } = Route.useParams();
  const { date } = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <DayView
      businessId={businessId}
      storeId={storeId}
      date={date}
      onDateChange={(next) => {
        void navigate({ search: { date: next }, replace: true });
      }}
    />
  );
}
