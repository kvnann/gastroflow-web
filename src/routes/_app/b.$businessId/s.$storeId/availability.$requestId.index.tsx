import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { requireSection } from '@/features/access/guards';
import { errorMessage } from '@/features/auth/auth-errors';
import { ResponseMatrix } from '@/features/availability/response-matrix';
import { availabilityOverviewQuery } from '@/features/availability/use-availability-queries';

export const Route = createFileRoute('/_app/b/$businessId/s/$storeId/availability/$requestId/')({
  beforeLoad: ({ context, params }) => requireSection(context, params, 'availability', 'view'),
  staticData: { titleKey: 'nav:availability' },
  component: OverviewPage,
});

function OverviewPage() {
  const { businessId, storeId, requestId } = Route.useParams();
  const { t } = useTranslation(['app', 'common']);
  const { data, error } = useQuery(availabilityOverviewQuery(businessId, storeId, requestId));
  return (
    <div className="grid gap-4">
      <Link
        to="/b/$businessId/s/$storeId/availability"
        params={{ businessId, storeId }}
        className="text-sm underline"
      >
        {t('app:availability.back')}
      </Link>
      {error && <p role="alert">{errorMessage(t, error)}</p>}
      {data ? (
        <ResponseMatrix overview={data} />
      ) : (
        !error && <p className="text-muted-foreground">{t('common:loading')}</p>
      )}
    </div>
  );
}
