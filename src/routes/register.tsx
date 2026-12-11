import { createFileRoute } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { AuthLayout } from '@/features/auth/auth-layout';
import { RedirectIfAuthenticated } from '@/features/auth/redirect-if-authenticated';
import { RegisterForm } from '@/features/auth/register-form';
import { redirectSearchSchema } from '@/features/auth/search';

export const Route = createFileRoute('/register')({
  validateSearch: redirectSearchSchema,
  staticData: { titleKey: 'auth:register.title' },
  component: RegisterPage,
});

function RegisterPage() {
  const { t } = useTranslation('auth');
  const { redirect } = Route.useSearch();
  return (
    <RedirectIfAuthenticated redirect={redirect}>
      <AuthLayout title={t('register.title')}>
        <RegisterForm />
      </AuthLayout>
    </RedirectIfAuthenticated>
  );
}
