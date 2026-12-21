import { monthOf, todayIn } from '@kvnann/gastroflow-domain';
import { resolveLocale } from '@kvnann/gastroflow-i18n';
import { useQuery } from '@tanstack/react-query';
import { createFileRoute, Link, Outlet, useSearch } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { PageHeading } from '@/components/page-heading';
import { requireSection } from '@/features/access/guards';
import { storeQuery } from '@/features/stores/use-store-queries';
import { MonthStatusBadge } from '@/features/time-tracking/month-status-badge';
import { useMonthCloses } from '@/features/time-tracking/use-time-tracking-queries';

export const Route = createFileRoute('/_app/b/$businessId/s/$storeId/time-tracking')({
  beforeLoad: ({ context, params }) => requireSection(context, params, 'time_tracking', 'view'),
  staticData: { titleKey: 'nav:timeTracking' },
  component: TimeTrackingLayout,
});

const tabClass =
  'rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground hover:text-foreground aria-[current=page]:bg-muted aria-[current=page]:text-foreground';

/** The month a page shows: its `date`, `month` or `from` search value, else the store's current month. */
function monthInView(search: Record<string, unknown>, today: string): string {
  for (const key of ['month', 'date', 'from']) {
    const value = search[key];
    if (typeof value === 'string' && /^\d{4}-\d{2}/.test(value)) return value.slice(0, 7);
  }
  return monthOf(today);
}

function TimeTrackingLayout() {
  const { t, i18n } = useTranslation(['nav', 'app']);
  const params = Route.useParams();
  const search = useSearch({ strict: false });
  const { data: store } = useQuery(storeQuery(params.businessId, params.storeId));
  const month = store ? monthInView(search, todayIn(store.timezone)) : null;
  const closes = useMonthCloses(
    params.businessId,
    params.storeId,
    month ? Number(month.slice(0, 4)) : 0,
  );
  const status = closes.data?.find((entry) => entry.month === month);
  return (
    <div className="grid gap-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <PageHeading>{t('nav:timeTracking')}</PageHeading>
        {status && store && (
          <MonthStatusBadge
            status={status}
            locale={resolveLocale(i18n.language)}
            timeZone={store.timezone}
          />
        )}
      </div>
      <nav aria-label={t('app:timeTracking.tabs')} className="flex flex-wrap gap-1 border-b pb-2">
        <Link
          to="/b/$businessId/s/$storeId/time-tracking"
          params={params}
          activeOptions={{ exact: true }}
          className={tabClass}
        >
          {t('app:timeTracking.today')}
        </Link>
        <Link to="/b/$businessId/s/$storeId/time-tracking/day" params={params} className={tabClass}>
          {t('app:timeTracking.day')}
        </Link>
        <Link
          to="/b/$businessId/s/$storeId/time-tracking/workers"
          params={params}
          className={tabClass}
        >
          {t('app:timeTracking.workers')}
        </Link>
        <Link
          to="/b/$businessId/s/$storeId/time-tracking/flags"
          params={params}
          className={tabClass}
        >
          {t('app:timeTracking.flags')}
        </Link>
        <Link
          to="/b/$businessId/s/$storeId/time-tracking/devices"
          params={params}
          className={tabClass}
        >
          {t('app:timeTracking.devices.tab')}
        </Link>
        <Link
          to="/b/$businessId/s/$storeId/time-tracking/settings"
          params={params}
          className={tabClass}
        >
          {t('app:timeTracking.settings.tab')}
        </Link>
      </nav>
      <Outlet />
    </div>
  );
}
