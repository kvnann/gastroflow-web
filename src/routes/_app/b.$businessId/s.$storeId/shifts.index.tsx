import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { ShiftPlanPage } from '@/features/shifts/shift-plan-page';

const searchSchema = z.object({ from: z.iso.date().optional(), to: z.iso.date().optional() });

export const Route = createFileRoute('/_app/b/$businessId/s/$storeId/shifts/')({
  staticData: { titleKey: 'nav:shifts' },
  // A malformed range falls back to the current weeks instead of failing the page.
  validateSearch: (search) => {
    const parsed = searchSchema.safeParse(search);
    return parsed.success ? parsed.data : {};
  },
  component: ShiftsIndex,
});

function ShiftsIndex() {
  const { businessId, storeId } = Route.useParams();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <ShiftPlanPage
      businessId={businessId}
      storeId={storeId}
      search={search}
      onSearchChange={(next) => {
        void navigate({ search: next ?? {}, replace: true });
      }}
    />
  );
}
