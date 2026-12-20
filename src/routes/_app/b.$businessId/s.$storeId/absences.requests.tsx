import { createFileRoute } from '@tanstack/react-router';
import { ApprovalQueue } from '@/features/absences/approval-queue';
import { useAccess } from '@/features/access/use-access';

export const Route = createFileRoute('/_app/b/$businessId/s/$storeId/absences/requests')({
  staticData: { titleKey: 'nav:absences' },
  component: RequestsPage,
});

function RequestsPage() {
  const { businessId, storeId } = Route.useParams();
  const access = useAccess();
  if (!access.ready) return null;
  return (
    <ApprovalQueue
      businessId={businessId}
      storeId={storeId}
      canEdit={access.can('absences', 'edit')}
    />
  );
}
