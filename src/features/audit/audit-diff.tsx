import type { ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { changedFields, isPayKey } from './changed-fields';

function Value({ value, hidden }: { value: unknown; hidden: boolean }) {
  const { t } = useTranslation('app');
  if (hidden) {
    return (
      <span className="italic text-muted-foreground" title={t('audit.hiddenHint')}>
        {t('audit.hidden')}
      </span>
    );
  }
  if (value === undefined || value === null) {
    return <span className="text-muted-foreground">{t('audit.empty')}</span>;
  }
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return <span>{String(value)}</span>;
  }
  return <span>{JSON.stringify(value)}</span>;
}

/** Before/after of one audit entry, listing only the fields that changed. */
export function AuditDiff({
  before,
  after,
  payHidden = false,
  ...props
}: {
  before: unknown;
  after: unknown;
  /** The API blanked pay figures for this reader; show them as hidden instead of empty. */
  payHidden?: boolean;
} & ComponentProps<'div'>) {
  const { t } = useTranslation('app');
  const fields = changedFields(before, after, payHidden);
  if (fields.length === 0) {
    return (
      <p className="text-sm text-muted-foreground" {...props}>
        {t('audit.noChanges')}
      </p>
    );
  }
  return (
    <div {...props}>
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="text-muted-foreground">
            <th className="py-1 pr-4 font-medium">{t('audit.field')}</th>
            <th className="py-1 pr-4 font-medium">{t('audit.before')}</th>
            <th className="py-1 font-medium">{t('audit.after')}</th>
          </tr>
        </thead>
        <tbody>
          {fields.map((field) => {
            const hidden = payHidden && isPayKey(field.key);
            return (
              <tr key={field.key} className="border-t">
                <td className="py-1 pr-4 font-mono text-xs">{field.key}</td>
                <td className="py-1 pr-4">
                  <Value value={field.before} hidden={hidden} />
                </td>
                <td className="py-1">
                  <Value value={field.after} hidden={hidden} />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
