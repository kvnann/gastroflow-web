import { createFileRoute } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { AuthLayout } from '@/features/auth/auth-layout';
import { ResetPasswordForm } from '@/features/auth/reset-password-form';
import { tokenSearchSchema } from '@/features/auth/search';

export const Route = createFileRoute('/reset-password')({
  validateSearch: tokenSearchSchema,
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const { t } = useTranslation('auth');
  const { token } = Route.useSearch();
  return (
    <AuthLayout title={t('reset.title')}>
      <ResetPasswordForm token={token} />
    </AuthLayout>
  );
}
