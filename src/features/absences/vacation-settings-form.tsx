import { carryOverUntilSchema, type VacationSettings } from '@kvnann/gastroflow-contracts';
import { resolveLocale } from '@kvnann/gastroflow-i18n';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { errorMessage } from '@/features/auth/auth-errors';
import { useSaveVacationSettings, vacationSettingsQuery } from './use-vacation-settings';

const selectClass =
  'h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs dark:bg-input/30';
const months = Array.from({ length: 12 }, (_, index) => index + 1);

function pad(value: number | string): string {
  return String(value).padStart(2, '0');
}

/** The business-wide deadline until which carried-over vacation days can be used. */
export function VacationSettingsForm({ businessId }: { businessId: string }) {
  const { data, error, refetch } = useQuery(vacationSettingsQuery(businessId));
  const { t } = useTranslation(['absences', 'common', 'app']);
  if (error) {
    return (
      <div role="alert" className="grid justify-items-start gap-2 text-sm text-destructive">
        {errorMessage(t, error)}
        <Button
          variant="outline"
          onClick={() => {
            void refetch();
          }}
        >
          {t('common:retry')}
        </Button>
      </div>
    );
  }
  if (!data) return <p className="text-muted-foreground">{t('common:loading')}</p>;
  // Keyed by version so a refetch after a conflict restarts the form from the stored values.
  return <Form key={data.version} businessId={businessId} settings={data} />;
}

function Form({ businessId, settings }: { businessId: string; settings: VacationSettings }) {
  const { t, i18n } = useTranslation(['absences', 'common', 'app']);
  const locale = resolveLocale(i18n.language);
  const save = useSaveVacationSettings(businessId);
  const [never, setNever] = useState(settings.carryOverUntil === null);
  const [month, setMonth] = useState(settings.carryOverUntil?.slice(0, 2) ?? '03');
  const [day, setDay] = useState(settings.carryOverUntil?.slice(3) ?? '31');
  const [failure, setFailure] = useState<string | null>(null);
  const monthName = new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' });

  const submit = async (): Promise<void> => {
    setFailure(null);
    const carryOverUntil = never ? null : `${pad(month)}-${pad(day)}`;
    if (carryOverUntil !== null && !carryOverUntilSchema.safeParse(carryOverUntil).success) {
      setFailure(t('errors:VALIDATION_FAILED'));
      return;
    }
    try {
      await save.mutateAsync({ carryOverUntil, version: settings.version });
      toast.success(t('absences:settings.saved'));
    } catch (caught) {
      setFailure(errorMessage(t, caught));
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('absences:settings.title')}</CardTitle>
      </CardHeader>
      <CardContent>
        <form
          className="grid max-w-md gap-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <div className="flex items-center gap-2">
            <input
              id="vacation-never"
              type="checkbox"
              checked={never}
              onChange={(event) => {
                setNever(event.target.checked);
              }}
            />
            <Label htmlFor="vacation-never">{t('absences:settings.neverExpires')}</Label>
          </div>
          <fieldset disabled={never} className="grid gap-2">
            <legend className="text-sm font-medium">
              {t('absences:settings.carryOverDeadline')}
            </legend>
            <div className="flex gap-2">
              <select
                aria-label={t('app:vacation.settings.month')}
                className={selectClass}
                value={month}
                onChange={(event) => {
                  setMonth(event.target.value);
                }}
              >
                {months.map((value) => (
                  <option key={value} value={pad(value)}>
                    {monthName.format(new Date(Date.UTC(2026, value - 1, 1)))}
                  </option>
                ))}
              </select>
              <Input
                aria-label={t('app:vacation.settings.day')}
                className="w-20"
                inputMode="numeric"
                value={day}
                onChange={(event) => {
                  setDay(event.target.value);
                }}
              />
            </div>
          </fieldset>
          {failure ? (
            <p role="alert" className="text-sm text-destructive">
              {failure}
            </p>
          ) : null}
          <div>
            <Button type="submit" disabled={save.isPending}>
              {t('common:save')}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
