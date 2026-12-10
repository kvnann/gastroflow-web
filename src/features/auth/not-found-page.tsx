import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { useDocumentTitle } from '@/features/navigation/use-document-title';
import { AuthLayout } from './auth-layout';

export function NotFoundPage() {
  const { t } = useTranslation('common');
  useDocumentTitle('common:notFound.title');
  return (
    <AuthLayout title={t('notFound.title')} description={t('notFound.description')}>
      <Link to="/" className="text-center text-sm underline">
        {t('notFound.home')}
      </Link>
    </AuthLayout>
  );
}
