import { ApiError, personnelNumberSchema } from '@kvnann/gastroflow-contracts';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { errorMessage } from '@/features/auth/auth-errors';
import { usePersonnelNumbers, usePutPersonnelNumbers } from './use-payroll-queries';

type Member = NonNullable<ReturnType<typeof usePersonnelNumbers>['data']>['members'][number];

/** Empty is "no number"; anything else must be a whole number the contract accepts. */
function parseNumber(text: string): number | null | 'invalid' {
  if (text.trim() === '') return null;
  const parsed = personnelNumberSchema.safeParse(
    /^\d+$/.test(text.trim()) ? Number(text) : Number.NaN,
  );
  return parsed.success ? parsed.data : 'invalid';
}

function Form({ businessId, members }: { businessId: string; members: readonly Member[] }) {
  // The numbers the form started from: a background refetch must not make untouched rows look changed.
  const [snapshot, setSnapshot] = useState(members);
  const { t } = useTranslation(['app', 'errors']);
  const save = usePutPersonnelNumbers(businessId);
  const sorted = [...snapshot].sort(
    (a, b) =>
      Number(a.status === 'left') - Number(b.status === 'left') ||
      a.lastName.localeCompare(b.lastName),
  );
  const [values, setValues] = useState(() =>
    Object.fromEntries(members.map((m) => [m.memberId, String(m.personnelNumber ?? '')])),
  );
  const [checked, setChecked] = useState(false);
  const [taken, setTaken] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  const parsed = new Map(snapshot.map((m) => [m.memberId, parseNumber(values[m.memberId] ?? '')]));
  const counts = new Map<number, number>();
  for (const value of parsed.values())
    if (typeof value === 'number') counts.set(value, (counts.get(value) ?? 0) + 1);
  const changed = snapshot.filter(
    (m) => (values[m.memberId] ?? '') !== String(m.personnelNumber ?? ''),
  );
  const rowError = (m: Member): 'invalid' | 'duplicate' | 'taken' | null => {
    const value = parsed.get(m.memberId);
    if (value === 'invalid') return 'invalid';
    if (typeof value === 'number' && (counts.get(value) ?? 0) > 1) return 'duplicate';
    if (taken && typeof value === 'number' && changed.includes(m)) return 'taken';
    return null;
  };

  const submit = async (): Promise<void> => {
    setChecked(true);
    setTaken(false);
    setFailure(null);
    const numbers = changed.map((m) => ({
      memberId: m.memberId,
      personnelNumber: parsed.get(m.memberId),
    }));
    const blocked = snapshot.some((m) => {
      const value = parsed.get(m.memberId);
      return value === 'invalid' || (typeof value === 'number' && (counts.get(value) ?? 0) > 1);
    });
    if (blocked) return;
    if (numbers.length === 0) return;
    try {
      const saved = await save.mutateAsync({
        numbers: numbers.map((n) => ({
          memberId: n.memberId,
          personnelNumber: typeof n.personnelNumber === 'number' ? n.personnelNumber : null,
        })),
      });
      // What was saved is the new starting point.
      setSnapshot(saved.members);
      setValues(
        Object.fromEntries(saved.members.map((m) => [m.memberId, String(m.personnelNumber ?? '')])),
      );
      setChecked(false);
      toast.success(t('app:payroll.settingsPage.personnelSaved'));
    } catch (caught) {
      if (caught instanceof ApiError && caught.code === 'PERSONNEL_NUMBER_TAKEN') setTaken(true);
      else setFailure(errorMessage(t, caught));
    }
  };

  return (
    <form
      className="grid max-w-xl gap-3"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <ul className="grid gap-2">
        {sorted.map((member) => {
          const name = `${member.firstName} ${member.lastName}`;
          const error = checked || taken ? rowError(member) : null;
          return (
            <li key={member.memberId} className="grid gap-1">
              <div className="flex flex-wrap items-center gap-3">
                <span className="w-56">
                  {name}
                  {member.status === 'left' && (
                    <span className="ml-2 text-xs text-muted-foreground">
                      {t('app:payroll.settingsPage.left')}
                    </span>
                  )}
                </span>
                <Input
                  aria-label={`${t('payroll:datev.personnelNumber')} ${name}`}
                  aria-invalid={error !== null}
                  className="w-28"
                  inputMode="numeric"
                  value={values[member.memberId] ?? ''}
                  onChange={(event) => {
                    setValues({ ...values, [member.memberId]: event.target.value });
                    setTaken(false);
                  }}
                />
              </div>
              {error && (
                <p role="alert" className="text-sm text-destructive">
                  {error === 'duplicate'
                    ? t('app:payroll.settingsPage.duplicate')
                    : error === 'taken'
                      ? t('errors:PERSONNEL_NUMBER_TAKEN')
                      : t('errors:VALIDATION_FAILED')}
                </p>
              )}
            </li>
          );
        })}
      </ul>
      {failure && (
        <p role="alert" className="text-sm text-destructive">
          {failure}
        </p>
      )}
      <div>
        <Button type="submit" disabled={save.isPending}>
          {t('app:payroll.settingsPage.savePersonnel')}
        </Button>
      </div>
    </form>
  );
}

/** Personnel numbers per member for the DATEV export; unique within the business. */
export function PersonnelNumbersForm({ businessId }: { businessId: string }) {
  const { t } = useTranslation(['app', 'common']);
  const { data, isError } = usePersonnelNumbers(businessId);
  if (isError) return <p role="alert">{t('app:payroll.loadError')}</p>;
  if (!data) return <p className="text-muted-foreground">{t('common:loading')}</p>;
  return <Form businessId={businessId} members={data.members} />;
}
