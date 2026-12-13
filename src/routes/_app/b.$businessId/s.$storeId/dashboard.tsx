import { createFileRoute } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { PageHeading } from '@/components/page-heading';
import { useSession } from '@/features/session/use-session';

export const Route = createFileRoute('/_app/b/$businessId/s/$storeId/dashboard')({
  staticData: { titleKey: 'nav:dashboard' },
  component: DashboardPage,
});

function DashboardPage() {
  const { t } = useTranslation('home');
  const session = useSession();
  if (session.status !== 'authenticated') return null;
  return (
    <div className="grid gap-2 p-5">
      <PageHeading>{t('greeting', { firstName: session.me.firstName })}</PageHeading>
      <p className="text-muted-foreground">{t('empty')}</p>
    </div>
  );
}
