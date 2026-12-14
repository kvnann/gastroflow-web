import { createFileRoute } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { PageHeading } from '@/components/page-heading';
import { requirePlatformAdmin } from '@/features/access/guards';
import { BusinessesTable } from '@/features/platform/businesses-table';

export const Route = createFileRoute('/_app/platform')({
  beforeLoad: ({ context }) => {
    requirePlatformAdmin(context);
  },
  staticData: { titleKey: 'platform:title' },
  component: PlatformPage,
});

function PlatformPage() {
  const { t } = useTranslation('platform');
  return (
    <div className="grid gap-4 p-5">
      <PageHeading>{t('businesses.title')}</PageHeading>
      <BusinessesTable />
    </div>
  );
}
