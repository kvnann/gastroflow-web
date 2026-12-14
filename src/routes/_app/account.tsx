import { createFileRoute, useRouter } from '@tanstack/react-router';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { PageHeading } from '@/components/page-heading';
import { ProfileForm } from '@/features/account/profile-form';
import { TwoFactorCard } from '@/features/account/two-factor-card';
import { VerifyEmailNotice } from '@/features/account/verify-email-notice';
import { NotificationPreferencesCard } from '@/features/notifications/notification-preferences-card';
import { accountSearchSchema } from '@/features/auth/search';
import { safeRedirect } from '@/features/auth/safe-redirect';
import { useSession } from '@/features/session/use-session';

export const Route = createFileRoute('/_app/account')({
  validateSearch: accountSearchSchema,
  staticData: { titleKey: 'account:title' },
  component: AccountPage,
});

function AccountPage() {
  const { t } = useTranslation('account');
  const { t: tn } = useTranslation('notifications');
  const session = useSession();
  const router = useRouter();
  const { setup2fa, return: returnTo } = Route.useSearch();
  const twoFactorOn = session.status === 'authenticated' && session.me.twoFactorEnabled;
  const wasOn = useRef(twoFactorOn);
  useEffect(() => {
    // Only turning it on here counts; arriving with it already on has nothing to return from.
    if (setup2fa === '1' && twoFactorOn && !wasOn.current) {
      router.history.replace(safeRedirect(returnTo));
    }
    wasOn.current = twoFactorOn;
  }, [setup2fa, twoFactorOn, returnTo, router]);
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
            {setup2fa === '1' && !session.me.twoFactorEnabled ? (
              <p role="status" className="max-w-xl rounded-md border p-3 text-sm">
                {t('ownerTwoFactor.required')}
              </p>
            ) : null}
            <TwoFactorCard me={session.me} />
          </section>
          <section className="grid max-w-xl gap-4" aria-labelledby="account-notifications">
            <h2 id="account-notifications" className="text-lg font-medium">
              {tn('preferences.title')}
            </h2>
            <NotificationPreferencesCard />
          </section>
        </>
      ) : null}
    </div>
  );
}
