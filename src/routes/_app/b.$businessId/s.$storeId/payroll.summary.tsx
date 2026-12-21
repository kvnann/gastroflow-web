import { createFileRoute, redirect } from '@tanstack/react-router';
import { myPermissionsQuery } from '@/features/access/use-access';
import { monthSearch } from '@/features/time-tracking/search';
import { SummaryView } from '@/features/payroll/summary-view';

export const Route = createFileRoute('/_app/b/$businessId/s/$storeId/payroll/summary')({
  // Owners only; everyone else with payroll access is sent to the runs.
  beforeLoad: async ({ context, params }) => {
    if (context.session.status !== 'authenticated') return;
    const permissions = await context.queryClient.query({
      ...myPermissionsQuery(params.businessId, params.storeId),
      staleTime: 0,
    });
    if (!permissions.isOwner) {
      // eslint-disable-next-line @typescript-eslint/only-throw-error -- redirect() is the router's control-flow signal
      throw redirect({ to: '/b/$businessId/s/$storeId/payroll', params, replace: true });
    }
  },
  staticData: { titleKey: 'nav:payroll' },
  validateSearch: monthSearch,
  component: SummaryPage,
});

function SummaryPage() {
  const { businessId, storeId } = Route.useParams();
  const { month } = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <SummaryView
      businessId={businessId}
      storeId={storeId}
      month={month}
      onMonthChange={(next) => {
        void navigate({ search: { month: next }, replace: true });
      }}
    />
  );
}
