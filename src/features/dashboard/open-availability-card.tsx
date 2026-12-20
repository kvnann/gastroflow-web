import { resolveLocale } from '@kvnann/gastroflow-i18n';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { availabilityRequestsQuery } from '@/features/availability/use-availability-queries';
import { formatShortDate } from '@/features/shifts/plan-format';
import { storeQuery } from '@/features/stores/use-store-queries';
import { formatDeadline } from '@/lib/days-format';

/** Open availability requests of the store, each with a link to fill it in. */
export function OpenAvailabilityCard({
  businessId,
  storeId,
}: {
  businessId: string;
  storeId: string;
}) {
  const { t, i18n } = useTranslation(['availability', 'app']);
  const locale = resolveLocale(i18n.language);
  const { data: store } = useQuery(storeQuery(businessId, storeId));
  const { data, isError } = useQuery(availabilityRequestsQuery(businessId, storeId, 'open'));
  return (
    <Card aria-labelledby="dashboard-availability">
      <CardHeader>
        <CardTitle id="dashboard-availability">{t('app:scheduler.openRequest')}</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-2 text-sm">
        {isError && <p role="alert">{t('app:dashboard.loadError')}</p>}
        {data?.length === 0 && (
          <p className="text-muted-foreground">{t('app:scheduler.noOpenRequest')}</p>
        )}
        {store &&
          data?.map((request) => (
            <p key={request.id}>
              <Link
                to="/b/$businessId/s/$storeId/availability/$requestId/my-response"
                params={{ businessId, storeId, requestId: request.id }}
                className="underline"
              >
                {formatShortDate(request.from, locale)} – {formatShortDate(request.to, locale)}
              </Link>{' '}
              ·{' '}
              {t('availability:requests.deadline', {
                deadline: formatDeadline(request.deadline, store.timezone, locale),
              })}
            </p>
          ))}
      </CardContent>
    </Card>
  );
}
