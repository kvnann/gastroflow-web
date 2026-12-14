import {
  ApiError,
  putSchedulingSettingsRequestSchema,
  schedulingSettingsSchema,
  type ClaimMode,
  type SchedulingSettings,
} from '@kvnann/gastroflow-contracts';
import { laborRulesFor, todayIn } from '@kvnann/gastroflow-domain';
import { resolveLocale, type Locale } from '@kvnann/gastroflow-i18n';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAccess } from '@/features/access/use-access';
import { errorMessage } from '@/features/auth/auth-errors';
import { businessQuery } from '@/features/context/use-business';
import { storeQuery } from '@/features/stores/use-store-queries';
import { minutesToInput, parseHoursToMinutes } from '@/lib/hours';
import { formatMinutesAsHours } from '@/lib/time-format';
import { schedulingSettingsQuery, useSaveSchedulingSettings } from './use-scheduling-queries';

/** One selectable rest period every half hour between the legal bounds. */
const restStepMinutes = 30;

type Hours = Record<number, { opens: string; closes: string }[]>;
type FieldName = 'openingHours' | 'minShift' | 'maxShift' | 'rest';

const weekdays = [1, 2, 3, 4, 5, 6, 7] as const;
const maxRangesPerDay = 2;

function toHours(settings: SchedulingSettings): Hours {
  const hours: Hours = {};
  for (const { weekday, opens, closes } of settings.openingHours) {
    (hours[weekday] ??= []).push({ opens, closes });
  }
  return hours;
}

function restOptions(min: number, max: number, current: number): number[] {
  const options: number[] = [];
  for (let minutes = min; minutes <= max; minutes += restStepMinutes) options.push(minutes);
  if (!options.includes(current)) options.push(current);
  return options.sort((a, b) => a - b);
}

function Field({
  id,
  label,
  error,
  hint,
  children,
}: {
  id: string;
  label: string;
  error: string | undefined;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint ? <p className="text-sm text-muted-foreground">{hint}</p> : null}
      {error ? (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** The editable form; remounted by its parent whenever fresh settings arrive. */
function SettingsForm({
  settings,
  restMinutes,
  readOnly,
  error,
  saving,
  onSubmit,
}: {
  settings: SchedulingSettings;
  restMinutes: { min: number; max: number };
  readOnly: boolean;
  error: string | null;
  saving: boolean;
  onSubmit: (body: Omit<SchedulingSettings, 'storeId'>) => void;
}) {
  const { t, i18n } = useTranslation(['scheduling', 'common', 'app']);
  const locale: Locale = resolveLocale(i18n.language);
  const [hours, setHours] = useState<Hours>(() => toHours(settings));
  const [minShift, setMinShift] = useState(minutesToInput(settings.minShiftMinutes, locale));
  const [maxShift, setMaxShift] = useState(minutesToInput(settings.maxShiftMinutes, locale));
  const [rest, setRest] = useState(settings.restMinutes);
  const [claimMode, setClaimMode] = useState<ClaimMode>(settings.claimMode);
  const [errors, setErrors] = useState<Partial<Record<FieldName, string>>>({});

  const range = (field: 'minShiftMinutes' | 'maxShiftMinutes') => {
    const schema = schedulingSettingsSchema.shape[field];
    return t('app:scheduling.hoursRange', {
      min: minutesToInput(schema.minValue ?? 0, locale),
      max: minutesToInput(schema.maxValue ?? 0, locale),
    });
  };

  const change = (weekday: number, index: number, key: 'opens' | 'closes', value: string) => {
    setHours((current) => ({
      ...current,
      [weekday]: (current[weekday] ?? []).map((entry, i) =>
        i === index ? { ...entry, [key]: value } : entry,
      ),
    }));
  };

  const submit = () => {
    const found: Partial<Record<FieldName, string>> = {};
    const minMinutes = parseHoursToMinutes(minShift, locale);
    const maxMinutes = parseHoursToMinutes(maxShift, locale);
    const candidate = {
      openingHours: weekdays.flatMap((weekday) =>
        (hours[weekday] ?? []).map((entry) => ({ weekday, ...entry })),
      ),
      minShiftMinutes: minMinutes ?? Number.NaN,
      maxShiftMinutes: maxMinutes ?? Number.NaN,
      restMinutes: rest,
      claimMode,
      version: settings.version,
    };
    const parsed = putSchedulingSettingsRequestSchema.safeParse(candidate);
    if (parsed.success) {
      setErrors({});
      onSubmit(parsed.data);
      return;
    }
    for (const issue of parsed.error.issues) {
      const key = issue.path[0];
      if (key === 'openingHours') found.openingHours = t('app:scheduling.hoursInvalid');
      if (key === 'minShiftMinutes') found.minShift = range('minShiftMinutes');
      if (key === 'maxShiftMinutes') {
        found.maxShift =
          minMinutes !== null && maxMinutes !== null && maxMinutes < minMinutes
            ? t('app:scheduling.maxBelowMin')
            : range('maxShiftMinutes');
      }
      if (key === 'restMinutes') found.rest = t('app:scheduling.restInvalid');
    }
    setErrors(found);
  };

  return (
    <form
      noValidate
      className="grid max-w-2xl gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <fieldset disabled={readOnly} className="m-0 grid min-w-0 gap-6 border-0 p-0">
        <section className="grid gap-3" aria-labelledby="opening-hours">
          <h2 id="opening-hours" className="text-lg font-medium">
            {t('scheduling:settings.openingHours')}
          </h2>
          {weekdays.map((weekday) => {
            const day = t(`scheduling:weekdays.${String(weekday)}`);
            const ranges = hours[weekday] ?? [];
            return (
              <div
                key={weekday}
                role="group"
                aria-label={day}
                className="grid items-start gap-2 sm:grid-cols-[8rem_1fr]"
              >
                <span className="pt-2 text-sm font-medium">{day}</span>
                <div className="grid gap-2">
                  {ranges.length === 0 ? (
                    <span className="pt-2 text-sm text-muted-foreground">
                      {t('scheduling:settings.closed')}
                    </span>
                  ) : null}
                  {ranges.map((entry, index) => (
                    <div key={index} className="flex flex-wrap items-center gap-2">
                      <Input
                        type="time"
                        step={300}
                        className="w-32"
                        aria-label={`${day}: ${t('scheduling:settings.opens')} ${String(index + 1)}`}
                        value={entry.opens}
                        onChange={(event) => {
                          change(weekday, index, 'opens', event.target.value);
                        }}
                      />
                      <span aria-hidden="true">–</span>
                      <Input
                        type="time"
                        step={300}
                        className="w-32"
                        aria-label={`${day}: ${t('scheduling:settings.closes')} ${String(index + 1)}`}
                        value={entry.closes}
                        onChange={(event) => {
                          change(weekday, index, 'closes', event.target.value);
                        }}
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setHours((current) => ({
                            ...current,
                            [weekday]: (current[weekday] ?? []).filter((_, i) => i !== index),
                          }));
                        }}
                      >
                        {t('app:scheduling.removeRange')}
                        <span className="sr-only">
                          {' '}
                          {day} {String(index + 1)}
                        </span>
                      </Button>
                    </div>
                  ))}
                  {ranges.length < maxRangesPerDay ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="justify-self-start"
                      onClick={() => {
                        setHours((current) => ({
                          ...current,
                          [weekday]: [...(current[weekday] ?? []), { opens: '', closes: '' }],
                        }));
                      }}
                    >
                      {t('scheduling:settings.addHours')}
                      <span className="sr-only"> {day}</span>
                    </Button>
                  ) : null}
                </div>
              </div>
            );
          })}
          {errors.openingHours ? (
            <p role="alert" className="text-sm text-destructive">
              {errors.openingHours}
            </p>
          ) : null}
        </section>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="min-shift" label={t('app:scheduling.minShift')} error={errors.minShift}>
            <Input
              id="min-shift"
              inputMode="decimal"
              value={minShift}
              aria-invalid={errors.minShift ? true : undefined}
              aria-describedby={errors.minShift ? 'min-shift-error' : undefined}
              onChange={(event) => {
                setMinShift(event.target.value);
              }}
            />
          </Field>
          <Field id="max-shift" label={t('app:scheduling.maxShift')} error={errors.maxShift}>
            <Input
              id="max-shift"
              inputMode="decimal"
              value={maxShift}
              aria-invalid={errors.maxShift ? true : undefined}
              aria-describedby={errors.maxShift ? 'max-shift-error' : undefined}
              onChange={(event) => {
                setMaxShift(event.target.value);
              }}
            />
          </Field>
        </div>

        <Field
          id="rest"
          label={t('app:scheduling.rest')}
          error={errors.rest}
          hint={t('scheduling:settings.restHint')}
        >
          <select
            id="rest"
            value={rest}
            className="h-9 w-48 rounded-md border border-input bg-transparent px-3 text-sm shadow-xs focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:bg-input/30"
            onChange={(event) => {
              setRest(Number(event.target.value));
            }}
          >
            {restOptions(restMinutes.min, restMinutes.max, settings.restMinutes).map((minutes) => (
              <option key={minutes} value={minutes}>
                {formatMinutesAsHours(minutes, locale)}
              </option>
            ))}
          </select>
        </Field>

        <fieldset className="m-0 grid gap-2 border-0 p-0">
          <legend className="mb-1 text-sm font-medium">{t('scheduling:settings.claimMode')}</legend>
          {(['instant', 'approval'] as const).map((mode) => (
            <label key={mode} className="flex items-start gap-2 text-sm">
              <input
                type="radio"
                name="claim-mode"
                className="mt-0.5"
                checked={claimMode === mode}
                onChange={() => {
                  setClaimMode(mode);
                }}
              />
              {t(
                mode === 'instant'
                  ? 'scheduling:settings.claimModeInstant'
                  : 'scheduling:settings.claimModeApproval',
              )}
            </label>
          ))}
        </fieldset>
      </fieldset>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {readOnly ? null : (
        <Button type="submit" className="justify-self-start" disabled={saving}>
          {t('common:save')}
        </Button>
      )}
    </form>
  );
}

/** Loads and saves the scheduling settings of a store; a stale version reloads the form. */
export function SchedulingSettingsPanel({
  businessId,
  storeId,
}: {
  businessId: string;
  storeId: string;
}) {
  const { t } = useTranslation(['scheduling', 'stores', 'common', 'app']);
  const queryClient = useQueryClient();
  const access = useAccess();
  const settings = useQuery(schedulingSettingsQuery(businessId, storeId));
  const store = useQuery(storeQuery(businessId, storeId));
  const business = useQuery(businessQuery(businessId));
  const save = useSaveSchedulingSettings(businessId, storeId);
  const [error, setError] = useState<string | null>(null);

  const failed = settings.error ?? store.error ?? business.error;
  if (failed) {
    return (
      <div role="alert" className="grid justify-items-start gap-2 text-sm text-destructive">
        {errorMessage(t, failed)}
        <Button
          variant="outline"
          onClick={() => {
            void Promise.all([settings.refetch(), store.refetch(), business.refetch()]);
          }}
        >
          {t('common:retry')}
        </Button>
      </div>
    );
  }
  if (!settings.data || !store.data || !business.data) {
    return <p className="text-muted-foreground">{t('common:loading')}</p>;
  }

  const rules = laborRulesFor(business.data.country, todayIn(store.data.timezone)).adult
    .restMinutes;
  const readOnly =
    store.data.status === 'archived' || !access.ready || !access.can('store_settings', 'edit');

  const submit = async (body: Omit<SchedulingSettings, 'storeId'>): Promise<void> => {
    setError(null);
    try {
      await save.mutateAsync(body);
      toast.success(t('scheduling:settings.saved'));
    } catch (caught) {
      if (caught instanceof ApiError && caught.code === 'VERSION_CONFLICT') {
        await queryClient.invalidateQueries({
          queryKey: schedulingSettingsQuery(businessId, storeId).queryKey,
        });
      }
      setError(errorMessage(t, caught));
    }
  };

  return (
    <div className="grid gap-4">
      {readOnly && access.ready ? (
        <p role="status" className="text-sm text-muted-foreground">
          {t('stores:edit.viewOnly')}
        </p>
      ) : null}
      <SettingsForm
        // Fresh settings replace the form state instead of showing a stale copy.
        key={settings.data.version}
        settings={settings.data}
        restMinutes={rules}
        readOnly={readOnly}
        error={error}
        saving={save.isPending}
        onSubmit={(body) => void submit(body)}
      />
    </div>
  );
}
