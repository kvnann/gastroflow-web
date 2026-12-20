import { vacationDaysSchema } from '@kvnann/gastroflow-contracts';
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
import { formatDays } from '@/lib/days-format';
import { useAddAdjustment, adjustmentsQuery } from './use-absence-queries';

/** Manual corrections of a vacation account: a signed number of days and the reason. */
export function AdjustmentsCard({
  businessId,
  storeId,
  memberId,
  year,
  canEdit,
}: {
  businessId: string;
  storeId: string;
  memberId: string;
  year: number;
  canEdit: boolean;
}) {
  const { t, i18n } = useTranslation(['absences', 'app', 'common']);
  const locale = resolveLocale(i18n.language);
  const { data, error } = useQuery(adjustmentsQuery(businessId, storeId, memberId));
  const add = useAddAdjustment(businessId, storeId, memberId);
  const [days, setDays] = useState('');
  const [reason, setReason] = useState('');
  const [failure, setFailure] = useState<string | null>(null);

  const submit = async (): Promise<void> => {
    setFailure(null);
    // The input uses the locale's decimal separator; the schema wants half days.
    const value = Number(days.trim().replace(',', '.'));
    const parsed = vacationDaysSchema.safeParse(value);
    if (days.trim() === '' || !parsed.success || value === 0 || reason.trim() === '') {
      setFailure(t('app:vacation.adjustments.invalid'));
      return;
    }
    try {
      await add.mutateAsync({ days: value, reason: reason.trim(), year });
      setDays('');
      setReason('');
      toast.success(t('app:vacation.adjustments.saved'));
    } catch (caught) {
      setFailure(errorMessage(t, caught));
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('absences:adjustments.title')}</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4">
        {error && <p role="alert">{errorMessage(t, error)}</p>}
        {data?.length === 0 && (
          <p className="text-muted-foreground">{t('absences:adjustments.empty')}</p>
        )}
        {data && data.length > 0 && (
          <ul className="grid gap-1 text-sm">
            {data.map((adjustment) => (
              <li key={adjustment.id}>
                <span className="font-medium">
                  {adjustment.days > 0 ? '+' : ''}
                  {formatDays(adjustment.days, locale)}
                </span>{' '}
                ({adjustment.year}) · {adjustment.reason} · {adjustment.createdBy.name}
              </li>
            ))}
          </ul>
        )}
        {canEdit && (
          <form
            className="grid max-w-md gap-3"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <div className="grid grid-cols-[8rem_1fr] gap-3">
              <div className="grid gap-2">
                <Label htmlFor="adjustment-days">{t('absences:adjustments.days')}</Label>
                <Input
                  id="adjustment-days"
                  inputMode="decimal"
                  value={days}
                  onChange={(event) => {
                    setDays(event.target.value);
                  }}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="adjustment-reason">{t('absences:adjustments.reason')}</Label>
                <Input
                  id="adjustment-reason"
                  value={reason}
                  maxLength={200}
                  onChange={(event) => {
                    setReason(event.target.value);
                  }}
                />
              </div>
            </div>
            {failure && (
              <p role="alert" className="text-sm text-destructive">
                {failure}
              </p>
            )}
            <div>
              <Button type="submit" disabled={add.isPending}>
                {t('absences:adjustments.add')}
              </Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
