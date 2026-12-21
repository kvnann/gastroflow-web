import { createFileRoute } from '@tanstack/react-router';
import { SettingsForm } from '@/features/time-tracking/settings-form';

export const Route = createFileRoute('/_app/b/$businessId/s/$storeId/time-tracking/settings')({
  staticData: { titleKey: 'nav:timeTracking' },
  component: SettingsPage,
});

function SettingsPage() {
  const { businessId, storeId } = Route.useParams();
  return <SettingsForm businessId={businessId} storeId={storeId} />;
}
