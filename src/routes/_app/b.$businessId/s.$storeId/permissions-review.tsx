import { createFileRoute } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { PageHeading } from '@/components/page-heading';
import { requireStoreOwner } from '@/features/access/guards';

export const Route = createFileRoute('/_app/b/$businessId/s/$storeId/permissions-review')({
  beforeLoad: ({ context, params }) => requireStoreOwner(context, params),
  staticData: { titleKey: 'nav:permissionReview' },
  component: Page,
});

function Page() {
  const { t } = useTranslation('nav');
  return (
    <div className="p-5">
      <PageHeading>{t('permissionReview')}</PageHeading>
    </div>
  );
}
