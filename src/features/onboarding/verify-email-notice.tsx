import { useTranslation } from 'react-i18next';
import { VerifyEmailNotice } from '@/features/account/verify-email-notice';

/** Shown instead of the onboarding form while the email address is unverified. */
export function OnboardingVerifyEmailNotice() {
  const { t } = useTranslation('business');
  return <VerifyEmailNotice message={t('onboarding.verifyEmail')} />;
}
