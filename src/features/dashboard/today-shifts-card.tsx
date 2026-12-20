import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { planViewQuery } from '@/features/shifts/use-shift-queries';
import { formatShiftTimes } from '@/lib/time-format';
import { cn } from '@/lib/utils';

/** The shifts of the store's current day (in the store's time zone); open ones are highlighted. */
export function TodayShiftsCard({
  businessId,
  storeId,
  today,
}: {
  businessId: string;
  storeId: string;
  today: string;
}) {
  const { t } = useTranslation(['home', 'shifts', 'app']);
  const { data, isError } = useQuery(
    planViewQuery(businessId, storeId, { from: today, to: today }),
  );
  const names = new Map(
    (data?.roster ?? []).map((entry) => [entry.memberId, `${entry.firstName} ${entry.lastName}`]),
  );
  const shifts = (data?.shifts ?? [])
    .filter((shift) => shift.date === today)
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  return (
    <Card aria-labelledby="dashboard-today">
      <CardHeader>
        <CardTitle id="dashboard-today">{t('home:dashboard.todayShifts')}</CardTitle>
      </CardHeader>
      <CardContent>
        {isError && <p role="alert">{t('app:dashboard.loadError')}</p>}
        {data && shifts.length === 0 && (
          <p className="text-muted-foreground">{t('home:dashboard.noShiftsToday')}</p>
        )}
        <ul className="grid gap-1 text-sm">
          {shifts.map((shift) => {
            const open = shift.assigneeMemberId === null;
            return (
              <li
                key={shift.id}
                data-open={open}
                className={cn(
                  'flex justify-between gap-3 rounded px-2 py-1',
                  open && 'bg-amber-500/15 font-medium',
                )}
              >
                <span>
                  {open
                    ? t('shifts:grid.openShifts')
                    : (names.get(shift.assigneeMemberId ?? '') ?? t('shifts:grid.unassigned'))}
                </span>
                <span>
                  {!shift.published && (
                    <span className="mr-2 rounded border border-dashed px-1 text-xs text-muted-foreground">
                      {t('app:scheduler.draftMarker')}
                    </span>
                  )}
                  {formatShiftTimes(shift)}
                </span>
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}
