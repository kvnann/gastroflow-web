import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

/** Sets `document.title` to "<page> · Gastroflow" in the UI language; no key leaves it unchanged. */
export function useDocumentTitle(pageKey: string | undefined): void {
  const { t } = useTranslation();
  const title =
    pageKey === undefined
      ? undefined
      : t('app:documentTitle', { page: t(pageKey), appName: t('common:appName') });
  useEffect(() => {
    if (title !== undefined) document.title = title;
  }, [title]);
}
