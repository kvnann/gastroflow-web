import { createFileRoute } from '@tanstack/react-router';
import { useAccess } from '@/features/access/use-access';
import { SurchargeEditor } from '@/features/payroll/surcharge-editor';

export const Route = createFileRoute('/_app/b/$businessId/s/$storeId/payroll/surcharges')({
  staticData: { titleKey: 'nav:payroll' },
  component: SurchargesPage,
});

function SurchargesPage() {
  const { businessId, storeId } = Route.useParams();
  const access = useAccess();
  return (
    <SurchargeEditor
      businessId={businessId}
      storeId={storeId}
      canEdit={access.ready && access.can('payroll', 'edit')}
    />
  );
}
