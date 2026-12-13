import { createFileRoute } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { PageHeading } from '@/components/page-heading';
import { Button } from '@/components/ui/button';
import { requireSection } from '@/features/access/guards';
import { useAccess } from '@/features/access/use-access';
import { errorMessage } from '@/features/auth/auth-errors';
import { StoreForm, type StoreFormValues } from '@/features/stores/store-form';
import { storeQuery, useUpdateStore } from '@/features/stores/use-store-queries';

export const Route = createFileRoute('/_app/b/$businessId/s/$storeId/store-settings')({
  beforeLoad: ({ context, params }) => requireSection(context, params, 'store_settings', 'view'),
  staticData: { titleKey: 'nav:storeSettings' },
  component: Page,
});

function Page() {
  const { t } = useTranslation(['nav', 'stores', 'common']);
  const { businessId, storeId } = Route.useParams();
  const access = useAccess();
  const { data: store, error: loadError, refetch } = useQuery(storeQuery(businessId, storeId));
  const update = useUpdateStore(businessId, storeId);
  const [error, setError] = useState<string | null>(null);

  const archived = store?.status === 'archived';
  // Until the permissions are known nothing may be edited.
  const readOnly = archived || !access.ready || !access.can('store_settings', 'edit');

  const submit = async (values: StoreFormValues): Promise<void> => {
    setError(null);
    try {
      await update.mutateAsync(values);
      toast.success(t('stores:edit.saved'));
    } catch (caught) {
      setError(errorMessage(t, caught));
    }
  };

  return (
    <div className="grid gap-4 p-5">
      <PageHeading>{t('nav:storeSettings')}</PageHeading>
      {loadError ? (
        <div role="alert" className="grid justify-items-start gap-2 text-sm text-destructive">
          {errorMessage(t, loadError)}
          <Button
            variant="outline"
            onClick={() => {
              void refetch();
            }}
          >
            {t('common:retry')}
          </Button>
        </div>
      ) : store ? (
        <>
          {archived ? (
            <p role="status" className="text-sm text-muted-foreground">
              {t('stores:archivedNotice')}
            </p>
          ) : readOnly && access.ready ? (
            <p role="status" className="text-sm text-muted-foreground">
              {t('stores:edit.viewOnly')}
            </p>
          ) : null}
          <StoreForm
            // A reloaded store replaces the form state instead of showing stale values.
            key={`${store.id}:${store.status}`}
            initial={store}
            readOnly={readOnly}
            submitLabel={t('common:save')}
            error={error}
            onSubmit={submit}
          />
        </>
      ) : (
        <p className="text-muted-foreground">{t('common:loading')}</p>
      )}
    </div>
  );
}
