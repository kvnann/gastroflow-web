import { createFileRoute } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { PageHeading } from '@/components/page-heading';
import { requireSection } from '@/features/access/guards';

export const Route = createFileRoute('/_app/b/$businessId/s/$storeId/store-settings')({
  beforeLoad: ({ context, params }) => requireSection(context, params, 'store_settings', 'view'),
  staticData: { titleKey: 'nav:storeSettings' },
  component: Page,
});

function Page() {
  const { t } = useTranslation('nav');
  return (
    <div className="p-5">
      <PageHeading>{t('storeSettings')}</PageHeading>
    </div>
  );
}
