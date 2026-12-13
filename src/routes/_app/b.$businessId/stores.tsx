import { createFileRoute } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { PageHeading } from '@/components/page-heading';
import { requireBusinessOwner } from '@/features/access/guards';

export const Route = createFileRoute('/_app/b/$businessId/stores')({
  beforeLoad: ({ context, params }) => requireBusinessOwner(context, params),
  staticData: { titleKey: 'stores:title' },
  component: StoresPage,
});

function StoresPage() {
  const { t } = useTranslation('stores');
  return (
    <div className="p-5">
      <PageHeading>{t('title')}</PageHeading>
    </div>
  );
}
