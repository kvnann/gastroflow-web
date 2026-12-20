import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '@/features/auth/auth-errors';
import { AvailabilityForm } from '@/features/availability/availability-form';
import { myAvailabilityRequestsQuery } from '@/features/availability/use-availability-queries';
import { storeQuery } from '@/features/stores/use-store-queries';

export const Route = createFileRoute(
  '/_app/b/$businessId/s/$storeId/availability/$requestId/my-response',
)({
  staticData: { titleKey: 'nav:availability' },
  component: MyResponsePage,
});

function MyResponsePage() {
  const { businessId, storeId, requestId } = Route.useParams();
  const { t } = useTranslation(['availability', 'app', 'common']);
  const mine = useQuery(myAvailabilityRequestsQuery(businessId));
  const { data: store } = useQuery(storeQuery(businessId, storeId));
  const request = mine.data?.find((candidate) => candidate.id === requestId);
  return (
    <div className="grid gap-4">
      <Link
        to="/b/$businessId/s/$storeId/availability"
        params={{ businessId, storeId }}
        className="text-sm underline"
      >
        {t('app:availability.back')}
      </Link>
      <h2 className="text-lg font-semibold">{t('availability:form.title')}</h2>
      {mine.error && <p role="alert">{errorMessage(t, mine.error)}</p>}
      {mine.data && !request && <p role="alert">{t('app:availability.notFound')}</p>}
      {request && store ? (
        // Keyed by the stored version so a reload after a save starts from the saved answer.
        <AvailabilityForm
          key={`${request.id}:${String(request.myResponse?.version)}`}
          businessId={businessId}
          storeId={storeId}
          storeZone={store.timezone}
          request={request}
        />
      ) : (
        !mine.error && !mine.data && <p className="text-muted-foreground">{t('common:loading')}</p>
      )}
    </div>
  );
}
