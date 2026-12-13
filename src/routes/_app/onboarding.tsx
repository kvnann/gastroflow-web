import { createFileRoute } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { PageHeading } from '@/components/page-heading';
import { CreateBusinessForm } from '@/features/onboarding/create-business-form';
import { OnboardingVerifyEmailNotice } from '@/features/onboarding/verify-email-notice';
import { useSession } from '@/features/session/use-session';

export const Route = createFileRoute('/_app/onboarding')({
  staticData: { titleKey: 'business:onboarding.title' },
  component: OnboardingPage,
});

function OnboardingPage() {
  const { t } = useTranslation('business');
  const session = useSession();
  return (
    <div className="grid gap-4 p-5">
      <PageHeading>{t('onboarding.title')}</PageHeading>
      {session.status === 'authenticated' ? (
        session.me.emailVerified ? (
          <CreateBusinessForm />
        ) : (
          <OnboardingVerifyEmailNotice />
        )
      ) : null}
    </div>
  );
}
