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
import { centsToInput, formatCents, parseEuroToCents } from '@/lib/money';
import { payOverrideQuery, useSavePayOverride } from './use-contract-queries';

/** The hourly rate that applies to one member in one store instead of the contract rate; an empty rate removes it. */
export function PayOverrideForm({
  businessId,
  memberId,
  storeId,
  storeName,
  canEdit,
}: {
  businessId: string;
  memberId: string;
  storeId: string;
  storeName: string;
  canEdit: boolean;
}) {
  const { t, i18n } = useTranslation(['contracts', 'app']);
  const locale = resolveLocale(i18n.language);
  const { data } = useQuery(payOverrideQuery(businessId, memberId, storeId));
  const save = useSavePayOverride(businessId, memberId, storeId);
  const [rate, setRate] = useState<string | null>(null);
  const [validFrom, setValidFrom] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const current = data?.payOverride ?? null;
  const rateValue =
    rate ?? (current?.hourlyRateCents != null ? centsToInput(current.hourlyRateCents, locale) : '');
  const fromValue = validFrom ?? current?.validFrom ?? '';

  const submit = async (): Promise<void> => {
    setError(null);
    const cents = rateValue.trim() === '' ? null : parseEuroToCents(rateValue, locale);
    if (rateValue.trim() !== '' && cents === null) {
      setError(t('app:contracts.errors.money'));
      return;
    }
    if (fromValue === '') {
      setError(t('app:contracts.errors.validFrom'));
      return;
    }
    try {
      await save.mutateAsync({ validFrom: fromValue, hourlyRateCents: cents });
      setRate(null);
      setValidFrom(null);
      toast.success(t('contracts:payOverride.saved'));
    } catch (caught) {
      setError(errorMessage(t, caught));
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('app:contracts.payOverride.title', { store: storeName })}</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-3">
        <p className="text-sm text-muted-foreground">
          {current?.hourlyRateCents != null
            ? t('contracts:perHour', { amount: formatCents(current.hourlyRateCents, locale) })
            : t('contracts:payOverride.none')}
        </p>
        {canEdit ? (
          <form
            className="grid max-w-sm gap-3"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <div className="grid gap-2">
              <Label htmlFor={`override-rate-${storeId}`}>{t('contracts:fields.hourlyRate')}</Label>
              <Input
                id={`override-rate-${storeId}`}
                inputMode="decimal"
                value={rateValue}
                onChange={(event) => {
                  setRate(event.target.value);
                }}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor={`override-from-${storeId}`}>{t('contracts:fields.validFrom')}</Label>
              <Input
                id={`override-from-${storeId}`}
                type="date"
                value={fromValue}
                onChange={(event) => {
                  setValidFrom(event.target.value);
                }}
              />
            </div>
            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
            <div>
              <Button type="submit" disabled={save.isPending}>
                {t('app:contracts.payOverride.save')}
              </Button>
            </div>
          </form>
        ) : null}
      </CardContent>
    </Card>
  );
}
