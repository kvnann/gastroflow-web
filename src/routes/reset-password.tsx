import { createFileRoute } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { AuthLayout } from '@/features/auth/auth-layout';
import { ResetPasswordForm } from '@/features/auth/reset-password-form';
import { tokenSearchSchema } from '@/features/auth/search';
import { useSearchToken } from '@/features/auth/use-search-token';

export const Route = createFileRoute('/reset-password')({
  validateSearch: tokenSearchSchema,
  staticData: { titleKey: 'auth:reset.title' },
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const { t } = useTranslation('auth');
  const token = useSearchToken(Route.useSearch().token);
  return (
    <AuthLayout title={t('reset.title')}>
      <ResetPasswordForm token={token} />
    </AuthLayout>
  );
}
