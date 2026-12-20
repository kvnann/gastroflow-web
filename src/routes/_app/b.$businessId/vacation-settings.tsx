import { createFileRoute } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { PageHeading } from '@/components/page-heading';
import { requireBusinessOwner } from '@/features/access/guards';
import { VacationSettingsForm } from '@/features/absences/vacation-settings-form';

export const Route = createFileRoute('/_app/b/$businessId/vacation-settings')({
  beforeLoad: ({ context, params }) => requireBusinessOwner(context, params),
  staticData: { titleKey: 'absences:settings.title' },
  component: VacationSettingsPage,
});

function VacationSettingsPage() {
  const { t } = useTranslation('absences');
  const { businessId } = Route.useParams();
  return (
    <div className="grid gap-4 p-5">
      <PageHeading>{t('settings.title')}</PageHeading>
      <VacationSettingsForm businessId={businessId} />
    </div>
  );
}
