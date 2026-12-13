import { createFileRoute } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { AuthLayout } from '@/features/auth/auth-layout';
import { ForgotPasswordForm } from '@/features/auth/forgot-password-form';
import { RedirectIfAuthenticated } from '@/features/auth/redirect-if-authenticated';
import { redirectSearchSchema } from '@/features/auth/search';

export const Route = createFileRoute('/forgot-password')({
  validateSearch: redirectSearchSchema,
  staticData: { titleKey: 'auth:forgot.title' },
  component: ForgotPasswordPage,
});

function ForgotPasswordPage() {
  const { t } = useTranslation('auth');
  const { redirect } = Route.useSearch();
  return (
    <RedirectIfAuthenticated redirect={redirect}>
      <AuthLayout title={t('forgot.title')} description={t('forgot.description')}>
        <ForgotPasswordForm />
      </AuthLayout>
    </RedirectIfAuthenticated>
  );
}
