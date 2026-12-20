import { createFileRoute } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { PageHeading } from '@/components/page-heading';
import { MyVacationPage } from '@/features/absences/my-vacation-page';

export const Route = createFileRoute('/_app/b/$businessId/me/vacation')({
  staticData: { titleKey: 'app:vacation.menu' },
  component: MyVacation,
});

function MyVacation() {
  const { businessId } = Route.useParams();
  const { t } = useTranslation('app');
  return (
    <div className="grid gap-4 p-5">
      <PageHeading>{t('vacation.menu')}</PageHeading>
      <MyVacationPage businessId={businessId} />
    </div>
  );
}
