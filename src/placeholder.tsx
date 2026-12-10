import { useTranslation } from 'react-i18next';

/** Temporary root content until the routes land. */
export function Placeholder() {
  const { t } = useTranslation('common');
  return (
    <main className="p-5">
      <h1 className="text-xl font-semibold">{t('appName')}</h1>
    </main>
  );
}
