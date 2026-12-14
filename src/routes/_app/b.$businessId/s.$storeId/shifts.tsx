import { createFileRoute, Link, Outlet } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { PageHeading } from '@/components/page-heading';

export const Route = createFileRoute('/_app/b/$businessId/s/$storeId/shifts')({
  staticData: { titleKey: 'nav:shifts' },
  component: ShiftsLayout,
});

const tabClass =
  'rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground hover:text-foreground aria-[current=page]:bg-muted aria-[current=page]:text-foreground';

function ShiftsLayout() {
  const { t } = useTranslation(['nav', 'app']);
  const params = Route.useParams();
  return (
    <div className="grid gap-4 p-5">
      <PageHeading>{t('nav:shifts')}</PageHeading>
      <nav aria-label={t('app:shiftPlan.tabs')} className="flex flex-wrap gap-1 border-b pb-2">
        <Link
          to="/b/$businessId/s/$storeId/shifts"
          params={params}
          activeOptions={{ exact: true }}
          className={tabClass}
        >
          {t('nav:shifts')}
        </Link>
      </nav>
      <Outlet />
    </div>
  );
}
