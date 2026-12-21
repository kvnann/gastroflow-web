import {
  ApiError,
  defaultWageTypeMappings,
  putPayrollSettingsRequestSchema,
  type PayrollSettings,
} from '@kvnann/gastroflow-contracts';
import { resolveLocale } from '@kvnann/gastroflow-i18n';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { errorMessage } from '@/features/auth/auth-errors';
import { usePayrollSettings, usePutPayrollSettings } from './use-payroll-queries';
import { WageTypeTable, type WageTypeRow } from './wage-type-table';

const defaultKeys: ReadonlySet<string> = new Set(
  defaultWageTypeMappings.map((m) => m.componentKey),
);

/** All default keys (saved values win) followed by the saved custom keys. */
function initialRows(settings: PayrollSettings): WageTypeRow[] {
  const saved = new Map(settings.wageTypes.map((m) => [m.componentKey, m]));
  const toRow = (m: {
    componentKey: string;
    wageType: number;
    transfer: 'hours' | 'amount';
  }): WageTypeRow => ({
    componentKey: m.componentKey,
    wageType: String(m.wageType),
    transfer: m.transfer,
  });
  return [
    ...defaultWageTypeMappings.map((m) => toRow(saved.get(m.componentKey) ?? m)),
    ...settings.wageTypes.filter((m) => !defaultKeys.has(m.componentKey)).map(toRow),
  ];
}

const numberOrNull = (text: string): number | null => (text.trim() === '' ? null : Number(text));

function Form({
  businessId,
  initial,
  onConflict,
}: {
  businessId: string;
  initial: PayrollSettings;
  onConflict: (conflict: boolean) => void;
}) {
  const { t, i18n } = useTranslation(['app', 'common']);
  const locale = resolveLocale(i18n.language);
  const save = usePutPayrollSettings(businessId);
  const [consultant, setConsultant] = useState(String(initial.datevConsultantNumber ?? ''));
  const [client, setClient] = useState(String(initial.datevClientNumber ?? ''));
  const [rows, setRows] = useState(() => initialRows(initial));
  const [failure, setFailure] = useState<string | null>(null);
  const confirmedAt = initial.confirmedAt;

  const submit = async (): Promise<void> => {
    setFailure(null);
    onConflict(false);
    const parsed = putPayrollSettingsRequestSchema.safeParse({
      datevConsultantNumber: numberOrNull(consultant),
      datevClientNumber: numberOrNull(client),
      wageTypes: rows.map((row) => ({
        componentKey: row.componentKey,
        wageType: row.wageType.trim() === '' ? Number.NaN : Number(row.wageType),
        transfer: row.transfer,
      })),
      // The version the form was loaded at; a refetch re-creates the form instead.
      version: initial.version,
    });
    if (!parsed.success) {
      const field = parsed.error.issues[0]?.path[0];
      setFailure(
        t('app:payroll.settingsPage.invalid', {
          field:
            field === 'datevConsultantNumber'
              ? t('app:payroll.settingsPage.consultant')
              : field === 'datevClientNumber'
                ? t('app:payroll.settingsPage.client')
                : t('app:payroll.settingsPage.wageTypes'),
        }),
      );
      return;
    }
    try {
      await save.mutateAsync(parsed.data);
      toast.success(t('app:payroll.settingsPage.saved'));
    } catch (caught) {
      if (caught instanceof ApiError && caught.code === 'VERSION_CONFLICT') onConflict(true);
      else setFailure(errorMessage(t, caught));
    }
  };

  return (
    <form
      className="grid gap-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <p className="text-sm text-muted-foreground">
        {confirmedAt
          ? t('app:payroll.settingsPage.confirmedAt', {
              date: new Intl.DateTimeFormat(locale, {
                day: '2-digit',
                month: '2-digit',
                year: 'numeric',
              }).format(new Date(confirmedAt)),
            })
          : t('app:payroll.settingsPage.notConfirmed')}
      </p>
      {!confirmedAt && (
        <p role="status" className="text-sm">
          {t('app:payroll.settingsPage.placeholderNote')}
        </p>
      )}
      <div className="grid max-w-md gap-4 sm:grid-cols-2">
        <div className="grid gap-1">
          <Label htmlFor="datev-consultant">{t('app:payroll.settingsPage.consultant')}</Label>
          <Input
            id="datev-consultant"
            inputMode="numeric"
            value={consultant}
            onChange={(event) => {
              setConsultant(event.target.value);
            }}
          />
        </div>
        <div className="grid gap-1">
          <Label htmlFor="datev-client">{t('app:payroll.settingsPage.client')}</Label>
          <Input
            id="datev-client"
            inputMode="numeric"
            value={client}
            onChange={(event) => {
              setClient(event.target.value);
            }}
          />
        </div>
      </div>
      <h3 className="font-medium">{t('app:payroll.settingsPage.wageTypes')}</h3>
      <WageTypeTable
        rows={rows}
        locale={locale}
        disabled={false}
        defaultKeys={defaultKeys}
        onChange={setRows}
      />
      {failure && (
        <p role="alert" className="text-sm text-destructive">
          {failure}
        </p>
      )}
      <div>
        <Button type="submit" disabled={save.isPending}>
          {t('app:payroll.settingsPage.saveConfirm')}
        </Button>
      </div>
    </form>
  );
}

/** Business-level DATEV numbers and wage-type mapping; saving confirms them. */
export function PayrollSettingsForm({ businessId }: { businessId: string }) {
  const { t } = useTranslation(['app', 'common']);
  const { data, isError } = usePayrollSettings(businessId);
  const [conflict, setConflict] = useState(false);
  if (isError) return <p role="alert">{t('app:payroll.loadError')}</p>;
  if (!data) return <p className="text-muted-foreground">{t('common:loading')}</p>;
  return (
    <div className="grid gap-4">
      {conflict && (
        <p role="alert" className="text-sm text-destructive">
          {t('app:payroll.settingsPage.conflict')}
        </p>
      )}
      {/* Fresh settings replace the form state: the version sent belongs to what is shown. */}
      <Form key={data.version} businessId={businessId} initial={data} onConflict={setConflict} />
    </div>
  );
}
