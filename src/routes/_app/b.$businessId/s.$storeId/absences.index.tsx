import { todayIn } from '@kvnann/gastroflow-domain';
import { useQuery } from '@tanstack/react-query';
import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { AbsenceCalendar } from '@/features/absences/absence-calendar';
import { RecordAbsenceDialog } from '@/features/absences/record-absence-dialog';
import { useAccess } from '@/features/access/use-access';
import { storeQuery } from '@/features/stores/use-store-queries';

const searchSchema = z.object({
  month: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
    .optional(),
});

export const Route = createFileRoute('/_app/b/$businessId/s/$storeId/absences/')({
  staticData: { titleKey: 'nav:absences' },
  // A malformed month falls back to the current one instead of failing the page.
  validateSearch: (search) => {
    const parsed = searchSchema.safeParse(search);
    return parsed.success ? parsed.data : {};
  },
  component: AbsencesIndex,
});

function AbsencesIndex() {
  const { businessId, storeId } = Route.useParams();
  const { month } = Route.useSearch();
  const navigate = Route.useNavigate();
  const access = useAccess();
  const { data: store } = useQuery(storeQuery(businessId, storeId));
  if (!access.ready || !store) return null;
  const canEdit = access.can('absences', 'edit');
  return (
    <div className="grid gap-4">
      {canEdit && (
        <div>
          <RecordAbsenceDialog businessId={businessId} storeId={storeId} />
        </div>
      )}
      <AbsenceCalendar
        businessId={businessId}
        storeId={storeId}
        month={month ?? todayIn(store.timezone).slice(0, 7)}
        canEdit={canEdit}
        onMonthChange={(next) => {
          void navigate({ search: { month: next }, replace: true });
        }}
      />
    </div>
  );
}
