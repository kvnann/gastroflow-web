import { createFileRoute } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

export const Route = createFileRoute('/_app/account')({ component: AccountPage });

function AccountPage() {
  const { t } = useTranslation('account');
  return (
    <main className="grid gap-2 p-5">
      <h1 className="text-xl font-semibold">{t('title')}</h1>
    </main>
  );
}
