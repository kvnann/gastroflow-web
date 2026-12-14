import { createFileRoute } from '@tanstack/react-router';
import { StaffingExceptions } from '@/features/scheduling/staffing-exceptions';
import { StaffingWeekEditor } from '@/features/scheduling/staffing-week-editor';

export const Route = createFileRoute('/_app/b/$businessId/s/$storeId/store-settings/staffing')({
  staticData: { titleKey: 'scheduling:staffing.title' },
  component: Page,
});

function Page() {
  const { businessId, storeId } = Route.useParams();
  return (
    <div className="grid gap-8">
      <StaffingWeekEditor businessId={businessId} storeId={storeId} />
      <StaffingExceptions businessId={businessId} storeId={storeId} />
    </div>
  );
}
