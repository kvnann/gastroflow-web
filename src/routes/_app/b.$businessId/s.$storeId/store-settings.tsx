import { createFileRoute, Link, Outlet } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { PageHeading } from '@/components/page-heading';
import { requireSection } from '@/features/access/guards';

export const Route = createFileRoute('/_app/b/$businessId/s/$storeId/store-settings')({
  beforeLoad: ({ context, params }) => requireSection(context, params, 'store_settings', 'view'),
  staticData: { titleKey: 'nav:storeSettings' },
  component: StoreSettingsLayout,
});

const tabClass =
  'rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground hover:text-foreground aria-[current=page]:bg-muted aria-[current=page]:text-foreground';

function StoreSettingsLayout() {
  const { t } = useTranslation(['nav', 'scheduling', 'app']);
  const params = Route.useParams();
  return (
    <div className="grid gap-4 p-5">
      <PageHeading>{t('nav:storeSettings')}</PageHeading>
      <nav aria-label={t('app:storeSettings.tabs')} className="flex flex-wrap gap-1 border-b pb-2">
        <Link
          to="/b/$businessId/s/$storeId/store-settings"
          params={params}
          activeOptions={{ exact: true }}
          className={tabClass}
        >
          {t('app:storeSettings.general')}
        </Link>
        <Link
          to="/b/$businessId/s/$storeId/store-settings/scheduling"
          params={params}
          className={tabClass}
        >
          {t('scheduling:settings.title')}
        </Link>
        <Link
          to="/b/$businessId/s/$storeId/store-settings/staffing"
          params={params}
          className={tabClass}
        >
          {t('scheduling:staffing.title')}
        </Link>
      </nav>
      <Outlet />
    </div>
  );
}
