import { createFileRoute } from '@tanstack/react-router';
import { AuthLayout } from '@/features/auth/auth-layout';
import { tokenSearchSchema } from '@/features/auth/search';
import { VerifyEmailView } from '@/features/auth/verify-email-view';

export const Route = createFileRoute('/verify-email')({
  validateSearch: tokenSearchSchema,
  component: VerifyEmailPage,
});

function VerifyEmailPage() {
  const { token } = Route.useSearch();
  return (
    <AuthLayout>
      <VerifyEmailView token={token} />
    </AuthLayout>
  );
}
