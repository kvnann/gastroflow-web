import { createFileRoute } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { useSession } from '@/features/session/use-session';

export const Route = createFileRoute('/_app/dashboard')({ component: DashboardPage });

function DashboardPage() {
  const { t } = useTranslation('home');
  const session = useSession();
  if (session.status !== 'authenticated') return null;
  return (
    <main className="grid gap-2 p-5">
      <h1 className="text-xl font-semibold">
        {t('greeting', { firstName: session.me.firstName })}
      </h1>
      <p className="text-muted-foreground">{t('empty')}</p>
    </main>
  );
}
