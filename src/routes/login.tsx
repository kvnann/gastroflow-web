import { createFileRoute } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { AuthLayout } from '@/features/auth/auth-layout';
import { LoginForm } from '@/features/auth/login-form';
import { RedirectIfAuthenticated } from '@/features/auth/redirect-if-authenticated';
import { redirectSearchSchema } from '@/features/auth/search';

export const Route = createFileRoute('/login')({
  validateSearch: redirectSearchSchema,
  staticData: { titleKey: 'auth:login.title' },
  component: LoginPage,
});

function LoginPage() {
  const { t } = useTranslation('auth');
  const { redirect } = Route.useSearch();
  return (
    <RedirectIfAuthenticated redirect={redirect}>
      <AuthLayout title={t('login.title')}>
        <LoginForm />
      </AuthLayout>
    </RedirectIfAuthenticated>
  );
}
