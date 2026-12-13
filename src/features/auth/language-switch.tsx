import { localeSchema, type Locale } from '@kvnann/gastroflow-contracts';
import { resolveLocale } from '@kvnann/gastroflow-i18n';
import { useTranslation } from 'react-i18next';

const locales: readonly Locale[] = localeSchema.options;

/** Language choice for signed-out pages; the language is saved on the profile once the user signs in. */
export function LanguageSwitch() {
  const { t, i18n } = useTranslation('common');
  return (
    <div className="flex items-center justify-center gap-2 text-sm">
      <label htmlFor="public-language">{t('language')}</label>
      <select
        id="public-language"
        value={resolveLocale(i18n.language)}
        onChange={(event) => {
          void i18n.changeLanguage(event.target.value);
        }}
        className="h-8 rounded-md border border-input bg-transparent px-2 text-sm focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
      >
        {locales.map((locale) => (
          <option key={locale} value={locale}>
            {t(`languages.${locale}`)}
          </option>
        ))}
      </select>
    </div>
  );
}
