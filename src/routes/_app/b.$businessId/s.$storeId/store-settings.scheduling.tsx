import { createFileRoute } from '@tanstack/react-router';
import { SchedulingSettingsPanel } from '@/features/scheduling/scheduling-settings-form';

export const Route = createFileRoute('/_app/b/$businessId/s/$storeId/store-settings/scheduling')({
  staticData: { titleKey: 'scheduling:settings.title' },
  component: Page,
});

function Page() {
  const { businessId, storeId } = Route.useParams();
  return <SchedulingSettingsPanel businessId={businessId} storeId={storeId} />;
}
