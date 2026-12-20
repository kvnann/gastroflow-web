import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { MyShiftsPage } from '@/features/shifts/my-shifts-page';

const searchSchema = z.object({ from: z.iso.date().optional(), to: z.iso.date().optional() });

export const Route = createFileRoute('/_app/b/$businessId/s/$storeId/my-shifts')({
  staticData: { titleKey: 'app:myShifts.nav' },
  // A malformed range falls back to the default weeks instead of failing the page.
  validateSearch: (search) => {
    const parsed = searchSchema.safeParse(search);
    return parsed.success ? parsed.data : {};
  },
  component: MyShiftsRoute,
});

function MyShiftsRoute() {
  const { businessId, storeId } = Route.useParams();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <MyShiftsPage
      businessId={businessId}
      storeId={storeId}
      search={search}
      onSearchChange={(next) => {
        void navigate({ search: next ?? {}, replace: true });
      }}
    />
  );
}
