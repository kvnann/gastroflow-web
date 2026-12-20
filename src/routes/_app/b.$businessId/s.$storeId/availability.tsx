import { createFileRoute, Outlet } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { PageHeading } from '@/components/page-heading';

export const Route = createFileRoute('/_app/b/$businessId/s/$storeId/availability')({
  staticData: { titleKey: 'nav:availability' },
  component: AvailabilityLayout,
});

function AvailabilityLayout() {
  const { t } = useTranslation('nav');
  return (
    <div className="grid gap-4 p-5">
      <PageHeading>{t('availability')}</PageHeading>
      <Outlet />
    </div>
  );
}
