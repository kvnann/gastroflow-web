import { resolveLocale } from '@kvnann/gastroflow-i18n';
import { todayIn } from '@kvnann/gastroflow-domain';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { usePendingAbsences } from '@/features/absences/use-pending-absences';
import { formatShortDate } from '@/features/shifts/plan-format';
import { storeQuery } from '@/features/stores/use-store-queries';

/** Requested absences waiting for a decision; only rendered for members who can decide. */
export function PendingAbsencesCard({
  businessId,
  storeId,
}: {
  businessId: string;
  storeId: string;
}) {
  const { t, i18n } = useTranslation(['absences', 'app']);
  const locale = resolveLocale(i18n.language);
  const { data: store } = useQuery(storeQuery(businessId, storeId));
  const { data, error } = usePendingAbsences(
    businessId,
    storeId,
    store ? todayIn(store.timezone) : null,
  );
  return (
    <Card aria-labelledby="dashboard-absences">
      <CardHeader>
        <CardTitle id="dashboard-absences">
          {t('app:scheduler.pendingAbsences')}
          {data && data.length > 0 && (
            <span className="ml-2 text-muted-foreground">({data.length})</span>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-2 text-sm">
        {error !== null && <p role="alert">{t('app:dashboard.loadError')}</p>}
        {data?.length === 0 && (
          <p className="text-muted-foreground">{t('app:scheduler.noPendingAbsences')}</p>
        )}
        <ul className="grid gap-1">
          {data?.slice(0, 5).map((absence) => (
            <li key={absence.id}>
              {absence.member.firstName} {absence.member.lastName}:{' '}
              {formatShortDate(absence.from, locale)} – {formatShortDate(absence.to, locale)}
            </li>
          ))}
        </ul>
        <Link
          to="/b/$businessId/s/$storeId/absences/requests"
          params={{ businessId, storeId }}
          className="underline"
        >
          {t('absences:queue.title')}
        </Link>
      </CardContent>
    </Card>
  );
}
