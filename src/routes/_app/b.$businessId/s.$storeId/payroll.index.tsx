import { createFileRoute } from '@tanstack/react-router';
import { payrollSearch } from '@/features/payroll/search';
import { RunView } from '@/features/payroll/run-view';

export const Route = createFileRoute('/_app/b/$businessId/s/$storeId/payroll/')({
  staticData: { titleKey: 'nav:payroll' },
  validateSearch: payrollSearch,
  component: RunsPage,
});

function RunsPage() {
  const { businessId, storeId } = Route.useParams();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <RunView
      businessId={businessId}
      storeId={storeId}
      search={search}
      onSearch={(next) => {
        void navigate({ search: next, replace: true });
      }}
    />
  );
}
