import { createFileRoute } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { PageHeading } from '@/components/page-heading';

export const Route = createFileRoute('/_app/onboarding')({
  staticData: { titleKey: 'business:onboarding.title' },
  component: OnboardingPage,
});

function OnboardingPage() {
  const { t } = useTranslation(['business', 'home']);
  return (
    <div className="grid gap-2 p-5">
      <PageHeading>{t('business:onboarding.title')}</PageHeading>
      <p className="text-muted-foreground">{t('home:noBusiness.description')}</p>
    </div>
  );
}
