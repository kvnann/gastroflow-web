import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { useAccess } from '@/features/access/use-access';
import { RequestList } from '@/features/availability/request-list';
import { storeQuery } from '@/features/stores/use-store-queries';

export const Route = createFileRoute('/_app/b/$businessId/s/$storeId/availability/')({
  staticData: { titleKey: 'nav:availability' },
  component: AvailabilityIndex,
});

function AvailabilityIndex() {
  const { businessId, storeId } = Route.useParams();
  const access = useAccess();
  const { data: store } = useQuery(storeQuery(businessId, storeId));
  if (!access.ready || !store) return null;
  return (
    <RequestList
      businessId={businessId}
      storeId={storeId}
      storeZone={store.timezone}
      canView={access.can('availability', 'view')}
      canEdit={access.can('availability', 'edit')}
    />
  );
}
