import { createFileRoute } from '@tanstack/react-router';
import { AuthLayout } from '@/features/auth/auth-layout';
import { tokenSearchSchema } from '@/features/auth/search';
import { useSearchToken } from '@/features/auth/use-search-token';
import { VerifyEmailView } from '@/features/auth/verify-email-view';

export const Route = createFileRoute('/verify-email')({
  validateSearch: tokenSearchSchema,
  staticData: { titleKey: 'app:titles.verifyEmail' },
  component: VerifyEmailPage,
});

function VerifyEmailPage() {
  const token = useSearchToken(Route.useSearch().token);
  return (
    <AuthLayout>
      <VerifyEmailView token={token} />
    </AuthLayout>
  );
}
