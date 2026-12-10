import { createFileRoute } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { AuthLayout } from '@/features/auth/auth-layout';
import { tokenSearchSchema } from '@/features/auth/search';
import { VerifyEmailView } from '@/features/auth/verify-email-view';

export const Route = createFileRoute('/verify-email')({
  validateSearch: tokenSearchSchema,
  component: VerifyEmailPage,
});

function VerifyEmailPage() {
  const { t } = useTranslation('auth');
  const { token } = Route.useSearch();
  return (
    <AuthLayout title={t('verify.sent')}>
      <VerifyEmailView token={token} />
    </AuthLayout>
  );
}
