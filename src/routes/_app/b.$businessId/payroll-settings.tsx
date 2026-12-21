import { createFileRoute } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { PageHeading } from '@/components/page-heading';
import { requireBusinessOwner } from '@/features/access/guards';

export const Route = createFileRoute('/_app/b/$businessId/payroll-settings')({
  beforeLoad: ({ context, params }) => requireBusinessOwner(context, params),
  staticData: { titleKey: 'nav:payrollSettings' },
  component: PayrollSettingsPage,
});

function PayrollSettingsPage() {
  const { t } = useTranslation('app');
  return (
    <div className="grid gap-4 p-5">
      <PageHeading>{t('payroll.settingsPage.title')}</PageHeading>
    </div>
  );
}
