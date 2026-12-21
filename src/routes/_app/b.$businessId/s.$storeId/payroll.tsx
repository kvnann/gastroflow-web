import { createFileRoute, Link, Outlet } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { PageHeading } from '@/components/page-heading';
import { useAccess } from '@/features/access/use-access';
import { requireSection } from '@/features/access/guards';

export const Route = createFileRoute('/_app/b/$businessId/s/$storeId/payroll')({
  beforeLoad: ({ context, params }) => requireSection(context, params, 'payroll', 'view'),
  staticData: { titleKey: 'nav:payroll' },
  component: PayrollLayout,
});

const tabClass =
  'rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground hover:text-foreground aria-[current=page]:bg-muted aria-[current=page]:text-foreground';

function PayrollLayout() {
  const { t } = useTranslation(['nav', 'app']);
  const params = Route.useParams();
  const access = useAccess();
  return (
    <div className="grid gap-4 p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <PageHeading>{t('nav:payroll')}</PageHeading>
        {access.isOwner && (
          <Link
            to="/b/$businessId/payroll-settings"
            params={{ businessId: params.businessId }}
            className="text-sm underline"
          >
            {t('app:payroll.settingsLink')}
          </Link>
        )}
      </div>
      <nav aria-label={t('app:payroll.tabs')} className="flex flex-wrap gap-1 border-b pb-2">
        <Link
          to="/b/$businessId/s/$storeId/payroll"
          params={params}
          activeOptions={{ exact: true }}
          className={tabClass}
        >
          {t('app:payroll.runs')}
        </Link>
        <Link
          to="/b/$businessId/s/$storeId/payroll/surcharges"
          params={params}
          className={tabClass}
        >
          {t('app:payroll.surcharges')}
        </Link>
        {access.isOwner && (
          <Link to="/b/$businessId/s/$storeId/payroll/summary" params={params} className={tabClass}>
            {t('app:payroll.summary')}
          </Link>
        )}
      </nav>
      <Outlet />
    </div>
  );
}
