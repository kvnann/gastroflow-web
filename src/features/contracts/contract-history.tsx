import { useQuery } from '@tanstack/react-query';
import { resolveLocale } from '@kvnann/gastroflow-i18n';
import type { Contract } from '@kvnann/gastroflow-contracts';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useAccess } from '@/features/access/use-access';
import { errorMessage } from '@/features/auth/auth-errors';
import { formatMinutesAsHours } from '@/lib/time-format';
import { formatCents } from '@/lib/money';
import { contractsQuery } from './use-contract-queries';

/** Contract versions with their validity ranges; the pay column is only there for callers who may see pay. */
export function ContractHistory({
  businessId,
  memberId,
}: {
  businessId: string;
  memberId: string;
}) {
  const { t, i18n } = useTranslation(['contracts', 'app', 'common']);
  const locale = resolveLocale(i18n.language);
  const access = useAccess();
  const { data, error, refetch } = useQuery(contractsQuery(businessId, memberId));
  const showPay = access.can('payroll', 'view');
  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' });
  const day = (iso: string): string => date.format(new Date(`${iso.slice(0, 10)}T12:00:00`));

  const pay = (contract: Contract): string => {
    const amount = (cents: number | null): string =>
      cents === null ? '–' : formatCents(cents, locale);
    if (contract.payType === 'hourly')
      return t('contracts:perHour', { amount: amount(contract.hourlyRateCents) });
    const salary = t('contracts:perMonth', { amount: amount(contract.monthlySalaryCents) });
    return contract.extraHoursEnabled
      ? `${salary} + ${t('contracts:perHour', { amount: amount(contract.extraHourlyRateCents) })}`
      : salary;
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('contracts:history')}</CardTitle>
      </CardHeader>
      <CardContent>
        {error ? (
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
        ) : !data ? (
          <p className="text-muted-foreground">{t('common:loading')}</p>
        ) : data.length === 0 ? (
          <p className="text-muted-foreground">{t('contracts:empty')}</p>
        ) : (
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b">
                <th className="px-3 py-2 font-medium">{t('app:contracts.history.period')}</th>
                <th className="px-3 py-2 font-medium">{t('contracts:fields.type')}</th>
                <th className="px-3 py-2 font-medium">{t('contracts:fields.weeklyHours')}</th>
                {showPay ? (
                  <th className="px-3 py-2 font-medium">{t('contracts:fields.payType')}</th>
                ) : null}
                <th className="px-3 py-2 font-medium">{t('contracts:fields.vacationDays')}</th>
              </tr>
            </thead>
            <tbody>
              {data.map((contract) => (
                <tr key={contract.id} className="border-b align-top">
                  <td className="px-3 py-2">
                    {day(contract.validFrom)} –{' '}
                    {contract.validTo ? day(contract.validTo) : t('app:contracts.history.open')}
                    {contract.validTo === null ? (
                      <span className="ml-2 text-xs text-muted-foreground">
                        {t('contracts:current')}
                      </span>
                    ) : null}
                  </td>
                  <td className="px-3 py-2">{t(`contracts:employmentTypes.${contract.type}`)}</td>
                  <td className="px-3 py-2">
                    {formatMinutesAsHours(contract.weeklyMinutes, locale)}
                  </td>
                  {showPay ? (
                    <td className="px-3 py-2">
                      {t(`contracts:payTypes.${contract.payType}`)}: {pay(contract)}
                    </td>
                  ) : null}
                  <td className="px-3 py-2">
                    {contract.vacationDaysPerYear}
                    {contract.warnings.length > 0 ? (
                      <ul className="mt-1 text-xs text-amber-700 dark:text-amber-400">
                        {contract.warnings.map((warning) => (
                          <li key={warning}>{t(`contracts:warnings.${warning}`)}</li>
                        ))}
                      </ul>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </CardContent>
    </Card>
  );
}
