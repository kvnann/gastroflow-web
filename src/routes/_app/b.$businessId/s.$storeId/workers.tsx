import { createFileRoute } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { PageHeading } from '@/components/page-heading';
import { requireSection } from '@/features/access/guards';

export const Route = createFileRoute('/_app/b/$businessId/s/$storeId/workers')({
  beforeLoad: ({ context, params }) => requireSection(context, params, 'workers', 'view'),
  staticData: { titleKey: 'nav:workers' },
  component: Page,
});

function Page() {
  const { t } = useTranslation('nav');
  return (
    <div className="p-5">
      <PageHeading>{t('workers')}</PageHeading>
    </div>
  );
}
