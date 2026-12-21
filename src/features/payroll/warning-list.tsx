import type { PayrollWarningValue } from '@kvnann/gastroflow-contracts';
import type { Locale } from '@kvnann/gastroflow-i18n';
import { useTranslation } from 'react-i18next';
import { knownWarnings, warningText } from './warning-text';

export function WarningList({
  warnings,
  locale,
}: {
  warnings: readonly PayrollWarningValue[];
  locale: Locale;
}) {
  const { t } = useTranslation(['payroll', 'app']);
  const shown = knownWarnings(warnings);
  if (shown.length === 0)
    return <p className="text-muted-foreground">{t('app:payroll.noWarnings')}</p>;
  return (
    <ul className="grid gap-1">
      {shown.map((warning, index) => (
        <li key={`${warning.code}-${String(index)}`}>{warningText(t, warning, locale)}</li>
      ))}
    </ul>
  );
}
