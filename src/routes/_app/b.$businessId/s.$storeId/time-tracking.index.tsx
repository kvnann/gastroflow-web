import { createFileRoute } from '@tanstack/react-router';
import { LiveBoard } from '@/features/time-tracking/live-board';

export const Route = createFileRoute('/_app/b/$businessId/s/$storeId/time-tracking/')({
  staticData: { titleKey: 'nav:timeTracking' },
  component: TodayPage,
});

function TodayPage() {
  const { businessId, storeId } = Route.useParams();
  return <LiveBoard businessId={businessId} storeId={storeId} />;
}
