import type { Absence } from '@kvnann/gastroflow-contracts';
import { resolveLocale } from '@kvnann/gastroflow-i18n';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { errorMessage } from '@/features/auth/auth-errors';
import { formatShortDate } from '@/features/shifts/plan-format';
import { isVersionConflict } from '@/features/shifts/shift-errors';
import { formatDays } from '@/lib/days-format';
import { BalanceLoader } from './balance-card';
import { RequestAbsenceDialog } from './request-vacation-dialog';
import { myAbsencesQuery, myBalanceQuery, useMyAbsenceWrites } from './use-absence-queries';

function MyAbsenceRow({ businessId, absence }: { businessId: string; absence: Absence }) {
  const { t, i18n } = useTranslation(['absences', 'app', 'errors']);
  const locale = resolveLocale(i18n.language);
  const { withdraw } = useMyAbsenceWrites(businessId, absence.storeId);
  return (
    <tr className="border-b">
      <td className="py-2 pr-3">{t(`absences:type.${absence.type ?? 'hidden'}`)}</td>
      <td className="py-2 pr-3">
        {formatShortDate(absence.from, locale)} – {formatShortDate(absence.to, locale)}
      </td>
      <td className="py-2 pr-3">
        {absence.vacationDays === null ? '–' : formatDays(absence.vacationDays, locale)}
      </td>
      <td className="py-2 pr-3">{t(`absences:status.${absence.status}`)}</td>
      <td className="py-2">
        {absence.status === 'requested' && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={withdraw.isPending}
            onClick={() => {
              withdraw.mutate(absence, {
                onError: (error) => {
                  toast.error(
                    isVersionConflict(error) ? t('app:absences.conflict') : errorMessage(t, error),
                  );
                },
              });
            }}
          >
            {t('absences:dialog.withdraw')}
          </Button>
        )}
      </td>
    </tr>
  );
}

/** The signed-in member's own vacation account and absence requests of one year. */
export function MyVacationPage({ businessId }: { businessId: string }) {
  const { t } = useTranslation(['absences', 'app', 'common']);
  const [year, setYear] = useState(() => new Date().getFullYear());
  const absences = useQuery(myAbsencesQuery(businessId, year));
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap gap-2">
        <RequestAbsenceDialog businessId={businessId} type="vacation" />
        <RequestAbsenceDialog businessId={businessId} type="sick" />
      </div>
      <BalanceLoader query={myBalanceQuery(businessId, year)} year={year} onYearChange={setYear} />
      <Card>
        <CardHeader>
          <CardTitle>{t('app:vacation.myAbsences')}</CardTitle>
        </CardHeader>
        <CardContent>
          {absences.error && <p role="alert">{errorMessage(t, absences.error)}</p>}
          {absences.data?.length === 0 && (
            <p className="text-muted-foreground">{t('absences:calendar.empty')}</p>
          )}
          {absences.data && absences.data.length > 0 && (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b text-left">
                  <th className="py-2 pr-3 font-medium">{t('absences:dialog.type')}</th>
                  <th className="py-2 pr-3 font-medium">{t('app:absences.period')}</th>
                  <th className="py-2 pr-3 font-medium">{t('app:absences.days')}</th>
                  <th className="py-2 pr-3 font-medium">{t('app:availability.list.status')}</th>
                  <th className="py-2 font-medium">
                    <span className="sr-only">{t('app:availability.list.actions')}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {absences.data.map((absence) => (
                  <MyAbsenceRow key={absence.id} businessId={businessId} absence={absence} />
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
