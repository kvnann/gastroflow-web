import { createFileRoute } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { PageHeading } from '@/components/page-heading';
import { requireSection } from '@/features/access/guards';
import { AuditList } from '@/features/audit/audit-list';

export const Route = createFileRoute('/_app/b/$businessId/s/$storeId/activities')({
  beforeLoad: ({ context, params }) => requireSection(context, params, 'activities', 'view'),
  staticData: { titleKey: 'nav:activities' },
  component: Page,
});

function Page() {
  const { t } = useTranslation('nav');
  const { businessId, storeId } = Route.useParams();
  return (
    <div className="grid gap-4 p-5">
      <PageHeading>{t('activities')}</PageHeading>
      <AuditList businessId={businessId} storeId={storeId} />
    </div>
  );
}
