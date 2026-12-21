import { createFileRoute } from '@tanstack/react-router';
import { DevicesTable } from '@/features/time-tracking/devices-table';

export const Route = createFileRoute('/_app/b/$businessId/s/$storeId/time-tracking/devices')({
  staticData: { titleKey: 'nav:timeTracking' },
  component: DevicesPage,
});

function DevicesPage() {
  const { businessId, storeId } = Route.useParams();
  return <DevicesTable businessId={businessId} storeId={storeId} />;
}
