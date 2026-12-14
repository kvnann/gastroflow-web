import { createFileRoute } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { PageHeading } from '@/components/page-heading';
import { Button } from '@/components/ui/button';
import { requireBusinessOwner } from '@/features/access/guards';
import { errorMessage } from '@/features/auth/auth-errors';
import { CreateStoreDialog } from '@/features/stores/create-store-dialog';
import { StoresTable } from '@/features/stores/stores-table';
import { storesQuery } from '@/features/stores/use-store-queries';

export const Route = createFileRoute('/_app/b/$businessId/stores')({
  beforeLoad: ({ context, params }) => requireBusinessOwner(context, params),
  staticData: { titleKey: 'stores:title' },
  component: StoresPage,
});

function StoresPage() {
  const { t } = useTranslation(['stores', 'common']);
  const { businessId } = Route.useParams();
  const { data, error, refetch } = useQuery(storesQuery(businessId));
  return (
    <div className="grid gap-4 p-5">
      <div className="flex items-center justify-between gap-4">
        <PageHeading>{t('stores:title')}</PageHeading>
        <CreateStoreDialog businessId={businessId} />
      </div>
      {error ? (
        <div role="alert" className="grid justify-items-start gap-2 text-sm text-destructive">
          {errorMessage(t, error)}
          <Button
            variant="outline"
            onClick={() => {
              void refetch();
            }}
          >
            {t('common:retry')}
          </Button>
        </div>
      ) : data ? (
        <StoresTable businessId={businessId} stores={data} />
      ) : (
        <p className="text-muted-foreground">{t('common:loading')}</p>
      )}
    </div>
  );
}
