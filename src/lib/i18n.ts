import { defaultLocale, namespaces, resources, type Locale } from '@kvnann/gastroflow-i18n';
import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';

export const i18n = i18next.createInstance();

/**
 * Initialises i18next with the shared resources, or switches language when already
 * initialised. `document.documentElement.lang` follows every language change.
 */
export async function initI18n(locale: Locale): Promise<void> {
  if (i18n.isInitialized) {
    await i18n.changeLanguage(locale);
    return;
  }
  i18n.on('languageChanged', (language) => {
    document.documentElement.lang = language;
  });
  await i18n.use(initReactI18next).init({
    resources,
    ns: [...namespaces],
    defaultNS: 'common',
    lng: locale,
    fallbackLng: defaultLocale,
    interpolation: { escapeValue: false },
  });
  document.documentElement.lang = i18n.language;
}
