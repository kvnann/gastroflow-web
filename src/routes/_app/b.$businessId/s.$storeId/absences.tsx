import { createFileRoute, Link, Outlet } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { PageHeading } from '@/components/page-heading';
import { requireSection } from '@/features/access/guards';
import { useAccess } from '@/features/access/use-access';

export const Route = createFileRoute('/_app/b/$businessId/s/$storeId/absences')({
  beforeLoad: ({ context, params }) => requireSection(context, params, 'absences', 'view'),
  staticData: { titleKey: 'nav:absences' },
  component: AbsencesLayout,
});

const tabClass =
  'rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground hover:text-foreground aria-[current=page]:bg-muted aria-[current=page]:text-foreground';

function AbsencesLayout() {
  const { t } = useTranslation(['nav', 'absences', 'app']);
  const params = Route.useParams();
  const access = useAccess();
  return (
    <div className="grid gap-4 p-5">
      <PageHeading>{t('nav:absences')}</PageHeading>
      <nav aria-label={t('app:absences.tabs')} className="flex flex-wrap gap-1 border-b pb-2">
        <Link
          to="/b/$businessId/s/$storeId/absences"
          params={params}
          activeOptions={{ exact: true }}
          className={tabClass}
        >
          {t('absences:calendar.title')}
        </Link>
        <Link to="/b/$businessId/s/$storeId/absences/requests" params={params} className={tabClass}>
          {t('absences:queue.title')}
        </Link>
        {access.isOwner && (
          <Link
            to="/b/$businessId/vacation-settings"
            params={{ businessId: params.businessId }}
            className={tabClass}
          >
            {t('absences:settings.title')}
          </Link>
        )}
      </nav>
      <Outlet />
    </div>
  );
}
