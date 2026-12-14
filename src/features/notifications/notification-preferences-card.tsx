import type { NotificationPreferences } from '@kvnann/gastroflow-contracts';
import { useQuery } from '@tanstack/react-query';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { preferencesQuery, useSavePreferences } from './use-notifications';

const emailOptions = [
  ['fallback', 'preferences.emailFallback'],
  ['always', 'preferences.emailAlways'],
  ['never', 'preferences.emailNever'],
] as const;

/** Push on/off and when to send email for shift notifications; every change is saved at once. */
export function NotificationPreferencesCard() {
  const { t } = useTranslation(['notifications', 'app']);
  const id = useId();
  const prefs = useQuery(preferencesQuery);
  const save = useSavePreferences();
  if (prefs.isError) return <p role="alert">{t('app:notificationPreferences.loadError')}</p>;
  if (!prefs.data) return null;
  const current = prefs.data;
  const update = (next: NotificationPreferences): void => {
    save.mutate(next);
  };
  return (
    <div className="grid gap-4">
      <div className="flex items-start gap-2">
        <input
          id={`${id}-push`}
          type="checkbox"
          className="mt-1"
          checked={current.push}
          disabled={save.isPending}
          onChange={(event) => {
            update({ ...current, push: event.target.checked });
          }}
        />
        <label htmlFor={`${id}-push`} className="grid text-sm">
          <span className="font-medium">{t('notifications:preferences.push')}</span>
          <span className="text-muted-foreground">{t('app:notificationPreferences.pushHint')}</span>
        </label>
      </div>
      <fieldset className="grid gap-2" disabled={save.isPending}>
        <legend className="mb-1 text-sm font-medium">{t('notifications:preferences.email')}</legend>
        {emailOptions.map(([value, key]) => (
          <label key={value} className="flex items-center gap-2 text-sm">
            <input
              type="radio"
              name={`${id}-email`}
              checked={current.email === value}
              onChange={() => {
                update({ ...current, email: value });
              }}
            />
            {t(`notifications:${key}`)}
          </label>
        ))}
      </fieldset>
      {save.isError ? (
        <p role="alert" className="text-sm text-destructive">
          {t('app:notificationPreferences.saveError')}
        </p>
      ) : null}
    </div>
  );
}
