import { ApiError, type MyAvailabilityRequest } from '@kvnann/gastroflow-contracts';
import { addDays } from '@kvnann/gastroflow-domain';
import { resolveLocale } from '@kvnann/gastroflow-i18n';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { errorMessage } from '@/features/auth/auth-errors';
import { formatShortDate } from '@/features/shifts/plan-format';
import { formatDeadline } from '@/lib/days-format';
import {
  addRange,
  copyPreviousWeek,
  copyToAll,
  initialDays,
  isDayValid,
  nextRange,
  periodDates,
  removeRange,
  replaceRange,
  setKind,
  toRequest,
  type DayState,
} from './availability-form-state';
import { DayCard } from './day-card';
import { useSubmitAvailability } from './use-availability-queries';

/** The member's own answer to an availability request: a week grid of day cards. */
export function AvailabilityForm({
  businessId,
  storeId,
  storeZone,
  request,
}: {
  businessId: string;
  storeId: string;
  storeZone: string;
  request: MyAvailabilityRequest;
}) {
  const { t, i18n } = useTranslation(['availability', 'app', 'errors']);
  const locale = resolveLocale(i18n.language);
  const submit = useSubmitAvailability(businessId, storeId, request.id);
  const [days, setDays] = useState<DayState[]>(() =>
    initialDays(request, request.myResponse?.days),
  );
  const [note, setNote] = useState(request.myResponse?.note ?? '');
  const [version, setVersion] = useState(request.myResponse?.version);
  const [failure, setFailure] = useState<string | null>(null);
  // A submission can lose against the deadline; the form then stays as typed, but locked.
  const [closedMeanwhile, setClosedMeanwhile] = useState(false);
  const readOnly = request.status === 'closed' || closedMeanwhile;
  const invalid = days.some((day) => !isDayValid(day));
  const weeks = periodDates(request).filter((_, index) => index % 7 === 0);

  const onSubmit = async (): Promise<void> => {
    setFailure(null);
    try {
      const saved = await submit.mutateAsync(toRequest(days, note, version));
      setVersion(saved.version);
      toast.success(t('availability:form.saved'));
    } catch (caught) {
      if (caught instanceof ApiError && caught.code === 'AVAILABILITY_REQUEST_CLOSED')
        setClosedMeanwhile(true);
      setFailure(errorMessage(t, caught));
    }
  };

  return (
    <form
      className="grid gap-6"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void onSubmit();
      }}
    >
      <p className="text-sm text-muted-foreground">
        {t('availability:requests.period', {
          from: formatShortDate(request.from, locale),
          to: formatShortDate(request.to, locale),
        })}
        {' · '}
        {t('availability:requests.deadline', {
          deadline: formatDeadline(request.deadline, storeZone, locale),
        })}
      </p>
      {readOnly && (
        <p role="status" className="rounded-md border p-3 text-sm">
          {t('availability:form.readOnly')}
        </p>
      )}
      {weeks.map((weekStart, weekIndex) => (
        <section
          key={weekStart}
          aria-label={t('app:availability.form.week', {
            from: formatShortDate(weekStart, locale),
            to: formatShortDate(addDays(weekStart, 6), locale),
          })}
          className="grid gap-3"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">
              {formatShortDate(weekStart, locale)} –{' '}
              {formatShortDate(addDays(weekStart, 6), locale)}
            </h3>
            {!readOnly && weekIndex > 0 && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setDays((current) => copyPreviousWeek(current, weekStart));
                }}
              >
                {t('availability:form.copyPreviousWeek')}
              </Button>
            )}
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
            {days
              .filter((day) => day.date >= weekStart && day.date <= addDays(weekStart, 6))
              .map((day) => (
                <DayCard
                  key={day.date}
                  day={day}
                  locale={locale}
                  readOnly={readOnly}
                  invalid={!isDayValid(day)}
                  onKind={(kind) => {
                    setDays((current) => setKind(current, day.date, kind));
                  }}
                  onAddRange={() => {
                    const range = nextRange(day.ranges);
                    if (!range) return;
                    setDays((current) => addRange(current, day.date, range) ?? current);
                  }}
                  onRange={(index, range) => {
                    setDays((current) => replaceRange(current, day.date, index, range));
                  }}
                  onRemoveRange={(index) => {
                    setDays((current) => removeRange(current, day.date, index));
                  }}
                  onCopyToAll={() => {
                    setDays((current) => copyToAll(current, day.date));
                  }}
                />
              ))}
          </div>
        </section>
      ))}
      <div className="grid max-w-xl gap-2">
        <Label htmlFor="availability-note">{t('app:availability.form.note')}</Label>
        <Input
          id="availability-note"
          value={note}
          maxLength={500}
          disabled={readOnly}
          onChange={(event) => {
            setNote(event.target.value);
          }}
        />
      </div>
      {failure && (
        <p role="alert" className="text-sm text-destructive">
          {failure}
        </p>
      )}
      {request.myResponse && (
        <p className="text-sm text-muted-foreground">
          {t('availability:form.submitted', {
            time: formatDeadline(request.myResponse.updatedAt, storeZone, locale),
          })}
        </p>
      )}
      {!readOnly && (
        <div>
          <Button type="submit" disabled={submit.isPending || invalid}>
            {t('availability:form.submit')}
          </Button>
        </div>
      )}
    </form>
  );
}
