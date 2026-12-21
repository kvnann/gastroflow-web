import { createFileRoute } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { PageHeading } from '@/components/page-heading';
import { requireBusinessOwner } from '@/features/access/guards';
import { PayrollSettingsForm } from '@/features/payroll/payroll-settings-form';
import { PersonnelNumbersForm } from '@/features/payroll/personnel-numbers-form';

export const Route = createFileRoute('/_app/b/$businessId/payroll-settings')({
  beforeLoad: ({ context, params }) => requireBusinessOwner(context, params),
  staticData: { titleKey: 'nav:payrollSettings' },
  component: PayrollSettingsPage,
});

function PayrollSettingsPage() {
  const { t } = useTranslation('app');
  const { businessId } = Route.useParams();
  return (
    <div className="grid gap-6 p-5">
      <PageHeading>{t('payroll.settingsPage.title')}</PageHeading>
      <PayrollSettingsForm businessId={businessId} />
      <section className="grid gap-3">
        <h2 className="font-medium">{t('payroll.settingsPage.personnelTitle')}</h2>
        <PersonnelNumbersForm businessId={businessId} />
      </section>
    </div>
  );
}
