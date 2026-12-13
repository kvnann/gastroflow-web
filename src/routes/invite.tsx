import { createFileRoute } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { tokenSearchSchema } from '@/features/auth/search';
import { AcceptInvitation } from '@/features/invitations/accept-invitation';
import { AuthLayout } from '@/features/auth/auth-layout';

export const Route = createFileRoute('/invite')({
  validateSearch: tokenSearchSchema,
  staticData: { titleKey: 'invitations:accept.title' },
  component: InvitePage,
});

function InvitePage() {
  const { t } = useTranslation('invitations');
  const { token } = Route.useSearch();
  return (
    <AuthLayout title={t('accept.title')}>
      <AcceptInvitation token={token} />
    </AuthLayout>
  );
}
