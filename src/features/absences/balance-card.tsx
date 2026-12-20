import type { VacationBalance } from '@kvnann/gastroflow-contracts';
import { resolveLocale } from '@kvnann/gastroflow-i18n';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { errorMessage } from '@/features/auth/auth-errors';
import { formatDays } from '@/lib/days-format';
import type { memberBalanceQuery, myBalanceQuery } from './use-absence-queries';

/** The vacation account of one year; amounts are days, `remaining` is what is left to plan. */
export function BalanceCard({
  balance,
  year,
  onYearChange,
}: {
  balance: VacationBalance;
  year: number;
  onYearChange: (year: number) => void;
}) {
  const { t, i18n } = useTranslation(['absences', 'app']);
  const locale = resolveLocale(i18n.language);
  const expires = balance.carryOverExpiresOn
    ? new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(
        new Date(`${balance.carryOverExpiresOn}T12:00:00Z`),
      )
    : null;
  const rows: { key: string; label: string; value: number; hint?: string | null }[] = [
    { key: 'allowance', label: t('absences:balance.allowance'), value: balance.allowance },
    {
      key: 'carriedOver',
      label: t('absences:balance.carriedOver'),
      value: balance.carriedOver,
      hint: expires && t('absences:balance.carryOverExpires', { date: expires }),
    },
    ...(balance.adjustments === 0
      ? []
      : [
          {
            key: 'adjustments',
            label: t('absences:adjustments.title'),
            value: balance.adjustments,
          },
        ]),
    { key: 'taken', label: t('absences:balance.taken'), value: balance.taken },
    { key: 'planned', label: t('absences:balance.planned'), value: balance.planned },
    { key: 'requested', label: t('absences:balance.requested'), value: balance.requested },
    { key: 'remaining', label: t('absences:balance.remaining'), value: balance.remaining },
  ];
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between gap-2">
        <CardTitle>
          {t('absences:balance.title')} · {t('absences:balance.year', { year })}
        </CardTitle>
        <div className="flex gap-1">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              onYearChange(year - 1);
            }}
          >
            {t('absences:calendar.previous')}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              onYearChange(year + 1);
            }}
          >
            {t('absences:calendar.next')}
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        <dl className="grid max-w-md grid-cols-[1fr_auto] gap-x-6 gap-y-1 text-sm">
          {rows.map((row) => (
            <div key={row.key} className="col-span-2 grid grid-cols-subgrid">
              <dt className={row.key === 'remaining' ? 'font-semibold' : undefined}>
                {row.label}
                {row.hint ? (
                  <span className="block text-xs text-muted-foreground">{row.hint}</span>
                ) : null}
              </dt>
              <dd className={row.key === 'remaining' ? 'text-right font-semibold' : 'text-right'}>
                {formatDays(row.value, locale)}
              </dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}

/** Loads a balance and shows it; the query decides whose account it is. */
export function BalanceLoader({
  query,
  year,
  onYearChange,
}: {
  query: ReturnType<typeof myBalanceQuery> | ReturnType<typeof memberBalanceQuery>;
  year: number;
  onYearChange: (year: number) => void;
}) {
  const { t } = useTranslation(['common']);
  const { data, error } = useQuery(query);
  if (error) return <p role="alert">{errorMessage(t, error)}</p>;
  if (!data) return <p className="text-muted-foreground">{t('common:loading')}</p>;
  return <BalanceCard balance={data} year={year} onYearChange={onYearChange} />;
}
