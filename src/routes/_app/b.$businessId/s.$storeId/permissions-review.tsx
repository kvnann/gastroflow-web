import { createFileRoute } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { PageHeading } from '@/components/page-heading';
import { requireStoreOwner } from '@/features/access/guards';
import { PermissionReview } from '@/features/audit/permission-review';

export const Route = createFileRoute('/_app/b/$businessId/s/$storeId/permissions-review')({
  beforeLoad: ({ context, params }) => requireStoreOwner(context, params),
  staticData: { titleKey: 'nav:permissionReview' },
  component: Page,
});

function Page() {
  const { t } = useTranslation(['nav', 'app']);
  const { businessId, storeId } = Route.useParams();
  return (
    <div className="grid gap-4 p-5">
      <PageHeading>{t('nav:permissionReview')}</PageHeading>
      <p className="text-sm text-muted-foreground">{t('app:permissionReview.description')}</p>
      <PermissionReview businessId={businessId} storeId={storeId} />
    </div>
  );
}
