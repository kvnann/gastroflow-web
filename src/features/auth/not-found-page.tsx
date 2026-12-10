import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { AuthLayout } from './auth-layout';

export function NotFoundPage() {
  const { t } = useTranslation('common');
  return (
    <AuthLayout title={t('notFound.title')} description={t('notFound.description')}>
      <Link to="/" className="text-center text-sm underline">
        {t('notFound.home')}
      </Link>
    </AuthLayout>
  );
}
