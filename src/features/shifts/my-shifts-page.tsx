import type { MyShift } from '@kvnann/gastroflow-contracts';
import { addDays, todayIn } from '@kvnann/gastroflow-domain';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { PageHeading } from '@/components/page-heading';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useMemberships } from '@/features/context/use-memberships';
import { storeQuery } from '@/features/stores/use-store-queries';
import { personColor } from './calendar-layout';
import { defaultMyShiftsRange, myShiftsWindow, type MyShiftsRange } from './my-shifts-range';
import { myShiftsQuery } from './use-my-shifts-query';
import { WeekCalendar } from './week-calendar';
import type { CalendarItem } from './calendar-layout';

interface PageProps {
  businessId: string;
  storeId: string;
  search: { from?: string | undefined; to?: string | undefined };
  /** `null` goes back to the default range. */
  onSearchChange: (next: MyShiftsRange | null) => void;
}

/** The store's local date; moves on after midnight in the store's zone without a reload. */
function useToday(timeZone: string | undefined): string | null {
  const [today, setToday] = useState<string | null>(timeZone ? todayIn(timeZone) : null);
  useEffect(() => {
    if (!timeZone) return;
    const update = (): void => {
      setToday(todayIn(timeZone));
    };
    update();
    const timer = setInterval(update, 60_000);
    return () => {
      clearInterval(timer);
    };
  }, [timeZone]);
  return timeZone ? (today ?? todayIn(timeZone)) : null;
}

function normalize(search: PageProps['search'], today: string): MyShiftsRange {
  const fallback = defaultMyShiftsRange(today);
  const from = search.from ?? fallback.from;
  const to = search.to ?? fallback.to;
  return { from, to: to < from ? from : to };
}

function itemsOf(
  shifts: readonly MyShift[],
  memberId: string | null,
  multiStore: boolean,
): CalendarItem[] {
  return shifts.map((shift) => ({
    id: shift.id,
    date: shift.date,
    startTime: shift.startTime,
    endTime: shift.endTime,
    // With one store the note leads the card, so it is not repeated below.
    description: multiStore ? shift.description : null,
    published: shift.published,
    tone: 'own',
    color: personColor(memberId ?? shift.id),
    title: multiStore ? shift.storeName : (shift.description ?? shift.storeName),
  }));
}

const noop = (): void => undefined;

/** The signed-in member's own published shifts, week by week across all stores of the business. */
export function MyShiftsPage({ businessId, storeId, search, onSearchChange }: PageProps) {
  const { t } = useTranslation(['app']);
  const { data: store, isError } = useQuery(storeQuery(businessId, storeId));
  const today = useToday(store?.timezone);
  if (isError) return <p role="alert">{t('app:shiftPlan.loadError')}</p>;
  if (!store || today === null) return null;
  const range = normalize(search, today);
  const fallback = defaultMyShiftsRange(today);
  return (
    <MyShiftsLoader
      businessId={businessId}
      timeZone={store.timezone}
      today={today}
      range={range}
      isCurrent={range.from === fallback.from && range.to === fallback.to}
      onSearchChange={onSearchChange}
    />
  );
}

function MyShiftsLoader({
  businessId,
  timeZone,
  today,
  range,
  isCurrent,
  onSearchChange,
}: {
  businessId: string;
  timeZone: string;
  today: string;
  range: MyShiftsRange;
  isCurrent: boolean;
  onSearchChange: (next: MyShiftsRange | null) => void;
}) {
  const { t } = useTranslation(['app', 'common']);
  const { data: memberships } = useMemberships();
  const membership = memberships?.find((entry) => entry.business.id === businessId);
  const memberId = membership?.memberId ?? null;
  const multiStore =
    (membership?.stores.filter((entry) => entry.status === 'active').length ?? 0) > 1;
  const window = useMemo(() => myShiftsWindow(range.from, range.to), [range.from, range.to]);
  const shifts = useQuery(myShiftsQuery(businessId, window.range));
  const items = useMemo(
    () => itemsOf(shifts.data ?? [], memberId, multiStore),
    [shifts.data, memberId, multiStore],
  );
  const set = (next: { from?: string; to?: string }): void => {
    const from = next.from ?? range.from;
    const to = next.to ?? range.to;
    if (from === '' || to === '') return;
    onSearchChange({ from, to: to < from ? from : to });
  };
  return (
    <div className="grid gap-4">
      <PageHeading>{t('app:myShifts.title')}</PageHeading>
      <div
        className="flex flex-wrap items-end gap-3"
        role="group"
        aria-label={t('app:shiftPlan.period')}
      >
        <div className="grid gap-1">
          <Label htmlFor="my-shifts-from">{t('app:shiftPlan.from')}</Label>
          <Input
            id="my-shifts-from"
            type="date"
            value={range.from}
            className="w-40"
            onChange={(event) => {
              set({ from: event.target.value });
            }}
          />
        </div>
        <div className="grid gap-1">
          <Label htmlFor="my-shifts-to">{t('app:shiftPlan.to')}</Label>
          <Input
            id="my-shifts-to"
            type="date"
            value={range.to}
            min={range.from}
            className="w-40"
            onChange={(event) => {
              set({ to: event.target.value });
            }}
          />
        </div>
        {!isCurrent && (
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              onSearchChange(null);
            }}
          >
            {t('app:shiftPlan.backToCurrent')}
          </Button>
        )}
      </div>
      {window.clamped && (
        <p className="text-xs text-muted-foreground">{t('app:myShifts.limited')}</p>
      )}
      {shifts.isError && (
        <div role="alert" className="flex items-center gap-3 text-sm">
          {t('app:shifts.loadError')}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              void shifts.refetch();
            }}
          >
            {t('common:retry')}
          </Button>
        </div>
      )}
      {shifts.isPending && <p className="text-sm text-muted-foreground">{t('common:loading')}</p>}
      {shifts.data && (
        <div className="grid gap-4">
          {window.weeks.map((weekStart) => (
            <WeekCalendar
              key={weekStart}
              dates={Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))}
              plan={undefined}
              items={items}
              today={today}
              canEdit={false}
              timeZone={timeZone}
              weekPublished
              onOpenShift={noop}
              onCreateShift={noop}
            />
          ))}
        </div>
      )}
    </div>
  );
}
