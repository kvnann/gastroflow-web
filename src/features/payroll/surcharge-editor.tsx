import { ApiError } from '@kvnann/gastroflow-contracts';
import {
  payrollRulesFor,
  surchargeKinds,
  todayIn,
  type SurchargeKind,
} from '@kvnann/gastroflow-domain';
import { resolveLocale } from '@kvnann/gastroflow-i18n';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { errorMessage } from '@/features/auth/auth-errors';
import { businessQuery } from '@/features/context/use-business';
import { storeQuery } from '@/features/stores/use-store-queries';
import { selectClass } from '@/features/time-tracking/time-errors';
import { formatBasisPoints } from './format';
import {
  fromPresets,
  fromRules,
  normalizeRow,
  toRequest,
  type RowField,
  type SurchargeRow,
} from './surcharge-form-state';
import { usePutSurchargeRules, useSurchargeRules } from './use-payroll-queries';

const months = Array.from({ length: 12 }, (_, index) => String(index + 1).padStart(2, '0'));
const emptyRow: SurchargeRow = {
  kind: 'night',
  percent: '',
  startTime: '20:00',
  endTime: '06:00',
  monthDay: null,
  carryUntil: '',
  onlyIfStartedBeforeMidnight: false,
};

/** The legal tax-free maximum of a kind in basis points, for the info hint; null when unknown. */
function taxFreeMax(
  kind: SurchargeKind,
  monthDay: string | null,
  country: string,
  date: string,
): number | null {
  try {
    const rules = payrollRulesFor(country, date);
    switch (kind) {
      case 'night':
        return Math.max(rules.nightWindow.basisPoints, rules.nightCoreWindow.basisPoints);
      case 'sunday':
        return rules.sundayBasisPoints;
      case 'holiday':
        return rules.holidayBasisPoints;
      case 'special_day': {
        const match = rules.specialDays.find((day) => day.monthDay === monthDay);
        return match?.basisPoints ?? Math.max(...rules.specialDays.map((day) => day.basisPoints));
      }
    }
  } catch {
    return null;
  }
}

function Editor({
  businessId,
  storeId,
  canEdit,
  initial,
  version,
  country,
  today,
  onConflict,
}: {
  businessId: string;
  storeId: string;
  canEdit: boolean;
  initial: SurchargeRow[];
  /** The version the rows were loaded at: the one sent, whatever a refetch brought since. */
  version: number;
  country: string;
  today: string;
  onConflict: (conflict: boolean) => void;
}) {
  const { t, i18n } = useTranslation(['payroll', 'app', 'common']);
  const locale = resolveLocale(i18n.language);
  const save = usePutSurchargeRules(businessId, storeId);
  const [rows, setRows] = useState(initial);
  const [issues, setIssues] = useState<{ row: number; field: RowField }[]>([]);
  const [failure, setFailure] = useState<string | null>(null);
  const [confirmPreset, setConfirmPreset] = useState(false);
  const disabled = !canEdit;

  const patch = (index: number, next: Partial<SurchargeRow>): void => {
    setRows(rows.map((row, i) => (i === index ? normalizeRow({ ...row, ...next }) : row)));
  };
  const applyPreset = (): void => {
    try {
      setRows(fromPresets(country, today, locale));
      setIssues([]);
    } catch {
      setFailure(t('app:payroll.loadError'));
    }
    setConfirmPreset(false);
  };
  const submit = async (): Promise<void> => {
    setFailure(null);
    const result = toRequest(rows, version, locale);
    if (!result.ok) {
      setIssues(result.issues);
      return;
    }
    setIssues([]);
    onConflict(false);
    try {
      const saved = await save.mutateAsync(result.request);
      setRows(fromRules(saved.rules, locale));
      toast.success(t('app:payroll.surchargeEditor.saved'));
    } catch (caught) {
      // The hook refetches on every error; the keyed wrapper then reloads the other person's rules.
      if (caught instanceof ApiError && caught.code === 'VERSION_CONFLICT') onConflict(true);
      else setFailure(errorMessage(t, caught));
    }
  };
  const issueOf = (row: number, field: RowField): boolean =>
    issues.some((issue) => issue.row === row && issue.field === field);
  const label = (key: string, index: number): string =>
    `${t(`app:payroll.surchargeEditor.${key}`)} ${String(index + 1)}`;

  return (
    <form
      className="grid gap-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      {!canEdit && (
        <p role="status" className="text-sm text-muted-foreground">
          {t('app:payroll.surchargeEditor.viewOnly')}
        </p>
      )}
      <p className="text-sm text-muted-foreground">{t('app:payroll.surchargeEditor.affectsNew')}</p>
      {rows.length === 0 && <p className="text-muted-foreground">{t('payroll:noRules')}</p>}
      <div className="grid gap-3">
        {rows.map((row, index) => {
          const max = taxFreeMax(
            row.kind,
            row.monthDay
              ? `${row.monthDay.month.padStart(2, '0')}-${row.monthDay.day.padStart(2, '0')}`
              : null,
            country,
            today,
          );
          return (
            <fieldset key={index} className="grid gap-2 rounded-md border p-3" disabled={disabled}>
              <div className="flex flex-wrap items-end gap-2">
                <select
                  aria-label={label('kind', index)}
                  className={`${selectClass} w-44`}
                  value={row.kind}
                  onChange={(event) => {
                    patch(index, { kind: event.target.value as SurchargeKind });
                  }}
                >
                  {surchargeKinds.map((kind) => (
                    <option key={kind} value={kind}>
                      {t(`payroll:surchargeKinds.${kind}`)}
                    </option>
                  ))}
                </select>
                <Input
                  aria-label={label('percent', index)}
                  aria-invalid={issueOf(index, 'percent')}
                  className="w-24"
                  inputMode="decimal"
                  value={row.percent}
                  onChange={(event) => {
                    patch(index, { percent: event.target.value });
                  }}
                />
                <Input
                  aria-label={label('start', index)}
                  type="time"
                  className="w-32"
                  value={row.startTime}
                  onChange={(event) => {
                    patch(index, { startTime: event.target.value });
                  }}
                />
                <Input
                  aria-label={label('end', index)}
                  type="time"
                  className="w-32"
                  value={row.endTime}
                  onChange={(event) => {
                    patch(index, { endTime: event.target.value });
                  }}
                />
                {row.monthDay && (
                  <>
                    <select
                      aria-label={label('month', index)}
                      className={`${selectClass} w-36`}
                      value={row.monthDay.month}
                      onChange={(event) => {
                        patch(index, {
                          monthDay: { month: event.target.value, day: row.monthDay?.day ?? '' },
                        });
                      }}
                    >
                      <option value="" />
                      {months.map((month) => (
                        <option key={month} value={month}>
                          {new Intl.DateTimeFormat(locale, {
                            month: 'long',
                            timeZone: 'UTC',
                          }).format(new Date(Date.UTC(2026, Number(month) - 1, 1)))}
                        </option>
                      ))}
                    </select>
                    <Input
                      aria-label={label('day', index)}
                      className="w-20"
                      inputMode="numeric"
                      value={row.monthDay.day}
                      onChange={(event) => {
                        patch(index, {
                          monthDay: { month: row.monthDay?.month ?? '', day: event.target.value },
                        });
                      }}
                    />
                  </>
                )}
                {row.kind !== 'night' && (
                  <Input
                    aria-label={label('carryUntil', index)}
                    type="time"
                    className="w-32"
                    value={row.carryUntil}
                    onChange={(event) => {
                      patch(index, { carryUntil: event.target.value });
                    }}
                  />
                )}
                {row.kind === 'night' && (
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={row.onlyIfStartedBeforeMidnight}
                      onChange={(event) => {
                        patch(index, { onlyIfStartedBeforeMidnight: event.target.checked });
                      }}
                    />
                    {t('app:payroll.surchargeEditor.onlyBeforeMidnight')}
                  </label>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label={t('app:payroll.surchargeEditor.remove', { n: index + 1 })}
                  onClick={() => {
                    setRows(rows.filter((_, i) => i !== index));
                  }}
                >
                  ×
                </Button>
              </div>
              {max !== null && (
                <p className="text-xs text-muted-foreground">
                  {t('app:payroll.surchargeEditor.taxFreeHint', {
                    percent: formatBasisPoints(max, locale),
                  })}
                </p>
              )}
              {issueOf(index, 'percent') && (
                <p role="alert" className="text-sm text-destructive">
                  {t('app:payroll.surchargeEditor.percentInvalid')}
                </p>
              )}
              {issueOf(index, 'monthDay') && (
                <p role="alert" className="text-sm text-destructive">
                  {t('app:payroll.surchargeEditor.dateRequired')}
                </p>
              )}
              {issues
                .filter(
                  (issue) =>
                    issue.row === index && issue.field !== 'percent' && issue.field !== 'monthDay',
                )
                .map((issue) => (
                  <p key={issue.field} role="alert" className="text-sm text-destructive">
                    {t('app:payroll.surchargeEditor.invalid', {
                      n: index + 1,
                      field: t(
                        `app:payroll.surchargeEditor.${issue.field === 'kind' ? 'kind' : issue.field === 'startTime' ? 'start' : issue.field === 'endTime' ? 'end' : 'carryUntil'}`,
                      ),
                    })}
                  </p>
                ))}
            </fieldset>
          );
        })}
      </div>
      {failure && (
        <p role="alert" className="text-sm text-destructive">
          {failure}
        </p>
      )}
      {canEdit && (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setRows([...rows, emptyRow]);
            }}
          >
            {t('app:payroll.surchargeEditor.add')}
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              if (rows.length > 0) setConfirmPreset(true);
              else applyPreset();
            }}
          >
            {t('payroll:surcharges.applyPreset')}
          </Button>
          <Button type="submit" disabled={save.isPending}>
            {t('common:save')}
          </Button>
        </div>
      )}
      <p className="text-sm text-muted-foreground">{t('payroll:surcharges.presetNote')}</p>
      <Dialog open={confirmPreset} onOpenChange={setConfirmPreset}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('payroll:surcharges.applyPreset')}</DialogTitle>
            <DialogDescription>{t('app:payroll.surchargeEditor.presetConfirm')}</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" onClick={applyPreset}>
              {t('common:confirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </form>
  );
}

/** The store's surcharge rules; read-only without `payroll: edit`. */
export function SurchargeEditor({
  businessId,
  storeId,
  canEdit,
}: {
  businessId: string;
  storeId: string;
  canEdit: boolean;
}) {
  const { t, i18n } = useTranslation(['app', 'common']);
  const rules = useSurchargeRules(businessId, storeId);
  const [conflict, setConflict] = useState(false);
  const business = useQuery(businessQuery(businessId));
  const { data: store } = useQuery(storeQuery(businessId, storeId));
  if (rules.isError || business.isError) return <p role="alert">{t('app:payroll.loadError')}</p>;
  if (!rules.data || !business.data || !store) {
    return <p className="text-muted-foreground">{t('common:loading')}</p>;
  }
  return (
    <div className="grid gap-4">
      {conflict && (
        <p role="alert" className="text-sm text-destructive">
          {t('app:payroll.surchargeEditor.conflict')}
        </p>
      )}
      <Editor
        // Fresh rules replace the editor state: what is shown is what the version belongs to.
        key={rules.data.version}
        businessId={businessId}
        storeId={storeId}
        canEdit={canEdit}
        initial={fromRules(rules.data.rules, resolveLocale(i18n.language))}
        version={rules.data.version}
        country={business.data.country}
        today={todayIn(store.timezone)}
        onConflict={setConflict}
      />
    </div>
  );
}
