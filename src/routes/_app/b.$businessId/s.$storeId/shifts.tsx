import { createFileRoute } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { PageHeading } from '@/components/page-heading';

export const Route = createFileRoute('/_app/b/$businessId/s/$storeId/shifts')({
  staticData: { titleKey: 'nav:shifts' },
  component: ShiftsPage,
});

function ShiftsPage() {
  const { t } = useTranslation('nav');
  return (
    <div className="grid gap-4 p-5">
      <PageHeading>{t('shifts')}</PageHeading>
    </div>
  );
}
