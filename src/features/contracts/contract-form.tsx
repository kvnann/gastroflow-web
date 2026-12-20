import {
  ApiError,
  createContractRequestSchema,
  vacationBelowMinimumDetailsSchema,
  type ContractWarning,
  type EmploymentType,
  type PayType,
} from '@kvnann/gastroflow-contracts';
import {
  defaultWorkingWeekdays,
  statutoryMinimumHalfDays,
  vacationRulesFor,
} from '@kvnann/gastroflow-domain';
import { resolveLocale, type Locale } from '@kvnann/gastroflow-i18n';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAccess } from '@/features/access/use-access';
import { errorMessage } from '@/features/auth/auth-errors';
import { businessQuery } from '@/features/context/use-business';
import { formatDayCount } from '@/lib/days-format';
import { splitDecimal } from '@/lib/decimal';
import { parseHoursToMinutes } from '@/lib/hours';
import { parseEuroToCents } from '@/lib/money';
import { useCreateContract } from './use-contract-queries';

const employmentTypes: EmploymentType[] = [
  'full_time',
  'part_time',
  'minijob',
  'werkstudent',
  'apprentice',
  'other',
];
const payTypes: PayType[] = ['hourly', 'fixed', 'fixed_plus_hourly'];
const workingDayOptions = [1, 2, 3, 4, 5, 6];
const weekdayOptions = [1, 2, 3, 4, 5, 6, 7];
const defaultWorkingDays = 5;

const selectClass =
  'h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs dark:bg-input/30';

interface Values {
  type: EmploymentType;
  validFrom: string;
  weeklyHours: string;
  workingDays: number;
  workingWeekdays: number[];
  payType: PayType;
  hourlyRate: string;
  monthlySalary: string;
  extraHoursEnabled: boolean;
  extraRate: string;
  vacation: string;
}

type Field = keyof Values;

/** The statutory minimum for an adult, in days; the API checks the member's own minimum again. */
function minimumFor(country: string, workingDays: number): number {
  const today = new Date().toISOString().slice(0, 10);
  return (
    statutoryMinimumHalfDays({
      workingDaysPerWeek: workingDays,
      birthDate: null,
      year: Number(today.slice(0, 4)),
      rules: vacationRulesFor(country, today),
    }) / 2
  );
}

function initialValues(country: string): Values {
  return {
    type: 'full_time',
    validFrom: '',
    weeklyHours: '',
    workingDays: defaultWorkingDays,
    workingWeekdays: defaultWorkingWeekdays(defaultWorkingDays),
    payType: 'hourly',
    hourlyRate: '',
    monthlySalary: '',
    extraHoursEnabled: false,
    extraRate: '',
    vacation: String(minimumFor(country, defaultWorkingDays)),
  };
}

/** Vacation days in steps of half a day, as the contract schema allows. */
function parseVacation(input: string, locale: Locale): number | null {
  const parts = splitDecimal(input, locale, 1);
  if (!parts || !['', '0', '5'].includes(parts.fraction)) return null;
  const days = Number(`${parts.whole}.${parts.fraction || '0'}`);
  return days <= 60 ? days : null;
}

function Warnings({ warnings }: { warnings: ContractWarning[] }) {
  const { t } = useTranslation('contracts');
  if (warnings.length === 0) return null;
  return (
    <ul role="status" className="grid gap-1 text-sm text-amber-700 dark:text-amber-400">
      {warnings.map((warning) => (
        <li key={warning}>{t(`warnings.${warning}`)}</li>
      ))}
    </ul>
  );
}

/** Creates a new contract version for a member; pay fields appear only for callers who may see pay. */
export function ContractForm({ businessId, memberId }: { businessId: string; memberId: string }) {
  const { t, i18n } = useTranslation(['contracts', 'app', 'scheduling']);
  const locale = resolveLocale(i18n.language);
  const access = useAccess();
  const create = useCreateContract(businessId, memberId);
  const { data: business } = useQuery(businessQuery(businessId));
  const country = business?.country ?? 'DE';
  const [values, setValues] = useState<Values>(() => initialValues(country));
  const [vacationTouched, setVacationTouched] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<ContractWarning[]>([]);

  const showPay = access.can('payroll', 'view');
  const minimum = minimumFor(country, values.workingDays);
  const set = <K extends Field>(field: K, value: Values[K]): void => {
    setValues((previous) => ({ ...previous, [field]: value }));
  };

  const submit = async (): Promise<void> => {
    const next: Partial<Record<Field, string>> = {};
    const invalid = (field: Field, key: string): void => {
      next[field] = t(`app:contracts.errors.${key}`);
    };
    const money = (field: Field, input: string): number | null => {
      const cents = parseEuroToCents(input, locale);
      if (cents === null) invalid(field, 'money');
      return cents;
    };
    if (values.validFrom === '') invalid('validFrom', 'validFrom');
    const weeklyMinutes = parseHoursToMinutes(values.weeklyHours, locale);
    if (weeklyMinutes === null) invalid('weeklyHours', 'hours');
    const vacationDaysPerYear = parseVacation(values.vacation, locale);
    if (vacationDaysPerYear === null) invalid('vacation', 'vacation');
    if (values.workingWeekdays.length !== values.workingDays)
      next.workingWeekdays = t('contracts:workingWeekdays.mismatch');
    let hourlyRateCents: number | null = null;
    let monthlySalaryCents: number | null = null;
    let extraHourlyRateCents: number | null = null;
    if (showPay) {
      if (values.payType === 'hourly') hourlyRateCents = money('hourlyRate', values.hourlyRate);
      else monthlySalaryCents = money('monthlySalary', values.monthlySalary);
      if (values.payType === 'fixed_plus_hourly' && values.extraHoursEnabled)
        extraHourlyRateCents = money('extraRate', values.extraRate);
    }
    setErrors(next);
    setFailure(null);
    if (Object.keys(next).length > 0) return;

    const parsed = createContractRequestSchema.safeParse({
      type: values.type,
      validFrom: values.validFrom,
      weeklyMinutes,
      workingDaysPerWeek: values.workingDays,
      workingWeekdays: [...values.workingWeekdays].sort((a, b) => a - b),
      payType: values.payType,
      hourlyRateCents,
      monthlySalaryCents,
      extraHourlyRateCents,
      extraHoursEnabled: values.payType === 'fixed_plus_hourly' && values.extraHoursEnabled,
      vacationDaysPerYear,
    });
    if (!parsed.success) {
      setFailure(t('app:contracts.errors.invalid'));
      return;
    }
    try {
      const saved = await create.mutateAsync(parsed.data);
      setWarnings(saved.warnings);
      setValues(initialValues(country));
      setVacationTouched(false);
      toast.success(t('contracts:saved'));
    } catch (caught) {
      setWarnings([]);
      const below =
        caught instanceof ApiError && caught.code === 'VACATION_BELOW_MINIMUM'
          ? vacationBelowMinimumDetailsSchema.safeParse(caught.details)
          : null;
      setFailure(
        below?.success
          ? `${errorMessage(t, caught)} ${t('contracts:vacationMinimum', { days: formatDayCount(below.data.minimum, locale) })}`
          : errorMessage(t, caught),
      );
    }
  };

  const textField = (field: Field, label: string, helper?: string) => {
    const error = errors[field];
    return (
      <div className="grid gap-2">
        <Label htmlFor={`contract-${field}`}>{label}</Label>
        <Input
          id={`contract-${field}`}
          inputMode={field === 'validFrom' ? undefined : 'decimal'}
          type={field === 'validFrom' ? 'date' : 'text'}
          value={String(values[field])}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `contract-${field}-error` : undefined}
          onChange={(event) => {
            if (field === 'vacation') setVacationTouched(true);
            set(field, event.target.value as never);
          }}
        />
        {helper ? <p className="text-sm text-muted-foreground">{helper}</p> : null}
        {error ? (
          <p id={`contract-${field}-error`} className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
      </div>
    );
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('contracts:create')}</CardTitle>
      </CardHeader>
      <CardContent>
        <form
          className="grid max-w-xl gap-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <div className="grid gap-2">
            <Label htmlFor="contract-type">{t('contracts:fields.type')}</Label>
            <select
              id="contract-type"
              className={selectClass}
              value={values.type}
              onChange={(event) => {
                set('type', event.target.value as EmploymentType);
              }}
            >
              {employmentTypes.map((type) => (
                <option key={type} value={type}>
                  {t(`contracts:employmentTypes.${type}`)}
                </option>
              ))}
            </select>
          </div>
          {textField('validFrom', t('contracts:fields.validFrom'))}
          {textField('weeklyHours', t('contracts:fields.weeklyHours'))}
          <div className="grid gap-2">
            <Label htmlFor="contract-working-days">{t('contracts:fields.workingDays')}</Label>
            <select
              id="contract-working-days"
              className={selectClass}
              value={values.workingDays}
              onChange={(event) => {
                const days = Number(event.target.value);
                setValues((previous) => ({
                  ...previous,
                  workingDays: days,
                  workingWeekdays: defaultWorkingWeekdays(days),
                  vacation: vacationTouched ? previous.vacation : String(minimumFor(country, days)),
                }));
              }}
            >
              {workingDayOptions.map((days) => (
                <option key={days} value={days}>
                  {days}
                </option>
              ))}
            </select>
          </div>
          <fieldset className="grid gap-2" aria-describedby="contract-weekdays-hint">
            <legend className="text-sm font-medium">{t('contracts:workingWeekdays.label')}</legend>
            <div className="flex flex-wrap gap-3">
              {weekdayOptions.map((weekday) => (
                <label key={weekday} className="flex items-center gap-1.5 text-sm">
                  <input
                    type="checkbox"
                    checked={values.workingWeekdays.includes(weekday)}
                    onChange={(event) => {
                      set(
                        'workingWeekdays',
                        event.target.checked
                          ? [...values.workingWeekdays, weekday]
                          : values.workingWeekdays.filter((day) => day !== weekday),
                      );
                    }}
                  />
                  {t(`scheduling:weekdaysShort.${String(weekday)}`)}
                </label>
              ))}
            </div>
            <p id="contract-weekdays-hint" className="text-sm text-muted-foreground">
              {t('contracts:workingWeekdays.hint')}
            </p>
            {errors.workingWeekdays ? (
              <p className="text-sm text-destructive">{errors.workingWeekdays}</p>
            ) : null}
          </fieldset>
          {showPay ? (
            <>
              <div className="grid gap-2">
                <Label htmlFor="contract-pay-type">{t('contracts:fields.payType')}</Label>
                <select
                  id="contract-pay-type"
                  className={selectClass}
                  value={values.payType}
                  onChange={(event) => {
                    set('payType', event.target.value as PayType);
                  }}
                >
                  {payTypes.map((type) => (
                    <option key={type} value={type}>
                      {t(`contracts:payTypes.${type}`)}
                    </option>
                  ))}
                </select>
              </div>
              {values.payType === 'hourly'
                ? textField('hourlyRate', t('contracts:fields.hourlyRate'))
                : textField('monthlySalary', t('contracts:fields.monthlySalary'))}
              {values.payType === 'fixed_plus_hourly' ? (
                <>
                  <div className="flex items-center gap-2">
                    <input
                      id="contract-extra-enabled"
                      type="checkbox"
                      role="switch"
                      checked={values.extraHoursEnabled}
                      onChange={(event) => {
                        set('extraHoursEnabled', event.target.checked);
                      }}
                    />
                    <Label htmlFor="contract-extra-enabled">
                      {t('contracts:fields.extraHoursEnabled')}
                    </Label>
                  </div>
                  {values.extraHoursEnabled
                    ? textField('extraRate', t('contracts:fields.extraHourlyRate'))
                    : null}
                </>
              ) : null}
            </>
          ) : null}
          {textField(
            'vacation',
            t('contracts:fields.vacationDays'),
            t('contracts:vacationMinimum', { days: formatDayCount(minimum, locale) }),
          )}
          {failure ? (
            <p role="alert" className="text-sm text-destructive">
              {failure}
            </p>
          ) : null}
          <Warnings warnings={warnings} />
          <div>
            <Button type="submit" disabled={create.isPending}>
              {t('contracts:create')}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
