import { addDays } from '@kvnann/gastroflow-domain';
import { resolveLocale } from '@kvnann/gastroflow-i18n';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatDay } from '@/features/shifts/plan-format';
import { openShiftsQuery } from './use-dashboard-queries';
import { formatShiftTimes } from '@/lib/time-format';

/** Unassigned shifts of the next seven days, with a link to the plan. */
export function OpenShiftsCard({
  businessId,
  storeId,
  today,
}: {
  businessId: string;
  storeId: string;
  today: string;
}) {
  const { t, i18n } = useTranslation(['home', 'app']);
  const locale = resolveLocale(i18n.language);
  const { data, isError } = useQuery(
    openShiftsQuery(businessId, storeId, { from: today, to: addDays(today, 6) }),
  );
  return (
    <Card aria-labelledby="dashboard-open">
      <CardHeader>
        <CardTitle id="dashboard-open">
          {t('home:dashboard.openShifts')}
          {data && data.items.length > 0 && (
            <span className="ml-2 text-muted-foreground">({data.items.length})</span>
          )}
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-2">
        {isError && <p role="alert">{t('app:dashboard.loadError')}</p>}
        {data?.items.length === 0 && (
          <p className="text-muted-foreground">{t('home:dashboard.noOpenShifts')}</p>
        )}
        <ul className="grid gap-1 text-sm">
          {data?.items.map(({ shift }) => (
            <li key={shift.id} className="flex justify-between gap-3">
              <span>{formatDay(shift.date, locale)}</span>
              <span>{formatShiftTimes(shift)}</span>
            </li>
          ))}
        </ul>
        <Link
          to="/b/$businessId/s/$storeId/shifts"
          params={{ businessId, storeId }}
          className="text-sm font-medium underline"
        >
          {t('app:dashboard.toPlan')}
        </Link>
      </CardContent>
    </Card>
  );
}
