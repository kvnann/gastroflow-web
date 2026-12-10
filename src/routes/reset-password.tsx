import { createFileRoute } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { AuthLayout } from '@/features/auth/auth-layout';
import { RedirectIfAuthenticated } from '@/features/auth/redirect-if-authenticated';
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
    <RedirectIfAuthenticated redirect={undefined}>
      <AuthLayout title={t('reset.title')}>
        <ResetPasswordForm token={token} />
      </AuthLayout>
    </RedirectIfAuthenticated>
  );
}
