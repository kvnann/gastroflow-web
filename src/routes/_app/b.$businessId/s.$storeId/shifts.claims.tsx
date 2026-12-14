import { createFileRoute } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { ClaimsTable } from '@/features/claims/claims-table';
import { useAccess } from '@/features/access/use-access';

export const Route = createFileRoute('/_app/b/$businessId/s/$storeId/shifts/claims')({
  staticData: { titleKey: 'nav:shifts' },
  component: ClaimsPage,
});

function ClaimsPage() {
  const { businessId, storeId } = Route.useParams();
  const { t } = useTranslation(['shifts', 'errors']);
  const access = useAccess();
  if (!access.ready) return null;
  if (!access.can('shifts', 'view')) return <p role="alert">{t('errors:FORBIDDEN')}</p>;
  return (
    <ClaimsTable businessId={businessId} storeId={storeId} canEdit={access.can('shifts', 'edit')} />
  );
}
