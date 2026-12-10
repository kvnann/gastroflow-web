import { createFileRoute } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { PageHeading } from '@/components/page-heading';
import { ProfileForm } from '@/features/account/profile-form';
import { TwoFactorCard } from '@/features/account/two-factor-card';
import { VerifyEmailNotice } from '@/features/account/verify-email-notice';
import { useSession } from '@/features/session/use-session';

export const Route = createFileRoute('/_app/account')({
  staticData: { titleKey: 'account:title' },
  component: AccountPage,
});

function AccountPage() {
  const { t } = useTranslation('account');
  const session = useSession();
  return (
    <div className="grid gap-8 p-5">
      <PageHeading>{t('title')}</PageHeading>
      {session.status === 'authenticated' ? (
        <>
          <section className="grid gap-4" aria-labelledby="account-profile">
            <h2 id="account-profile" className="text-lg font-medium">
              {t('profile.title')}
            </h2>
            {session.me.emailVerified ? null : <VerifyEmailNotice />}
            <ProfileForm me={session.me} />
          </section>
          <section className="grid max-w-xl gap-4" aria-labelledby="account-security">
            <h2 id="account-security" className="text-lg font-medium">
              {t('security.title')}
            </h2>
            <TwoFactorCard me={session.me} />
          </section>
        </>
      ) : null}
    </div>
  );
}
