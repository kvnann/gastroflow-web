import {
  putStaffingExceptionRequestSchema,
  type StaffingException,
} from '@kvnann/gastroflow-contracts';
import { addDays, todayIn } from '@kvnann/gastroflow-domain';
import { resolveLocale } from '@kvnann/gastroflow-i18n';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAccess } from '@/features/access/use-access';
import { errorMessage } from '@/features/auth/auth-errors';
import { storeQuery } from '@/features/stores/use-store-queries';
import { emptyWindow, fromDraft, toDraft, type WindowDraft } from './staffing-window';
import { WindowFields } from './staffing-window-fields';
import {
  staffingExceptionsQuery,
  usePutStaffingException,
  useRemoveStaffingException,
} from './use-scheduling-queries';

/** The range of the list: the store's today and a year ahead (both ends inclusive). */
const horizonDays = 365;
const maxWindows = 20;

type Mode = 'replace' | 'closed';

function ExceptionDialog({
  businessId,
  storeId,
  today,
  initial,
  onClose,
}: {
  businessId: string;
  storeId: string;
  today: string;
  initial: StaffingException | null;
  onClose: () => void;
}) {
  const { t } = useTranslation(['scheduling', 'common', 'app']);
  const put = usePutStaffingException(businessId, storeId);
  const [date, setDate] = useState(initial?.date ?? '');
  const [mode, setMode] = useState<Mode>(initial?.mode ?? 'replace');
  const [windows, setWindows] = useState<WindowDraft[]>(initial ? initial.items.map(toDraft) : []);
  const [note, setNote] = useState(initial?.note ?? '');
  const [error, setError] = useState<string | null>(null);

  const submit = async (): Promise<void> => {
    setError(null);
    if (date === '') {
      setError(t('app:staffing.dateRequired'));
      return;
    }
    const body = putStaffingExceptionRequestSchema.safeParse({
      mode,
      items: mode === 'closed' ? [] : windows.map(fromDraft),
      note: note.trim() === '' ? null : note.trim(),
    });
    if (!body.success) {
      const overlapping = body.error.issues.some(
        (issue) => issue.path[0] === 'items' && issue.path.length === 1,
      );
      setError(t(overlapping ? 'app:staffing.overlap' : 'app:staffing.invalid'));
      return;
    }
    try {
      await put.mutateAsync({ date, body: body.data });
      toast.success(t('app:staffing.exceptionSaved'));
      onClose();
    } catch (caught) {
      setError(errorMessage(t, caught));
    }
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {initial ? t('app:staffing.exceptionEdit') : t('scheduling:staffing.addException')}
          </DialogTitle>
        </DialogHeader>
        <form
          noValidate
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <div className="grid gap-1.5">
            <Label htmlFor="exception-date">{t('scheduling:staffing.exceptionDate')}</Label>
            <Input
              id="exception-date"
              type="date"
              min={today}
              max={addDays(today, horizonDays)}
              value={date}
              disabled={initial !== null}
              onChange={(event) => {
                setDate(event.target.value);
              }}
            />
          </div>
          <fieldset className="m-0 grid gap-2 border-0 p-0">
            <legend className="mb-1 text-sm font-medium">{t('scheduling:staffing.mode')}</legend>
            {(['replace', 'closed'] as const).map((option) => (
              <label key={option} className="flex items-start gap-2 text-sm">
                <input
                  type="radio"
                  name="exception-mode"
                  className="mt-0.5"
                  checked={mode === option}
                  onChange={() => {
                    setMode(option);
                  }}
                />
                {t(`scheduling:staffing.modes.${option}`)}
              </label>
            ))}
          </fieldset>
          {mode === 'replace' ? (
            <div className="grid gap-3">
              {windows.map((window, index) => (
                <div key={index} className="grid gap-2 rounded-md border p-3">
                  <WindowFields
                    idPrefix={`exception-${String(index)}`}
                    value={window}
                    onChange={(next) => {
                      setWindows((current) =>
                        current.map((entry, i) => (i === index ? next : entry)),
                      );
                    }}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="justify-self-start"
                    onClick={() => {
                      setWindows((current) => current.filter((_, i) => i !== index));
                    }}
                  >
                    {t('app:staffing.delete')}
                    <span className="sr-only"> {String(index + 1)}</span>
                  </Button>
                </div>
              ))}
              {windows.length < maxWindows ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="justify-self-start"
                  onClick={() => {
                    setWindows((current) => [...current, emptyWindow]);
                  }}
                >
                  {t('scheduling:staffing.addWindow')}
                </Button>
              ) : null}
            </div>
          ) : null}
          <div className="grid gap-1.5">
            <Label htmlFor="exception-note">{t('app:staffing.note')}</Label>
            <Input
              id="exception-note"
              maxLength={200}
              value={note}
              onChange={(event) => {
                setNote(event.target.value);
              }}
            />
          </div>
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              {t('common:cancel')}
            </Button>
            <Button type="submit" disabled={put.isPending}>
              {t('common:save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** The day-specific staffing needs of the next 12 months, with a dialog to add and change them. */
export function StaffingExceptions({
  businessId,
  storeId,
}: {
  businessId: string;
  storeId: string;
}) {
  const { t, i18n } = useTranslation(['scheduling', 'common', 'app']);
  const locale = resolveLocale(i18n.language);
  const access = useAccess();
  const store = useQuery(storeQuery(businessId, storeId));
  const today = store.data ? todayIn(store.data.timezone) : null;
  const range = today ? { from: today, to: addDays(today, horizonDays) } : null;
  const exceptions = useQuery({
    ...staffingExceptionsQuery(businessId, storeId, range ?? { from: '', to: '' }),
    enabled: range !== null,
  });
  const remove = useRemoveStaffingException(businessId, storeId);
  const [editing, setEditing] = useState<StaffingException | 'new' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const readOnly = !access.ready || !access.can('store_settings', 'edit');

  const failed = store.error ?? exceptions.error;
  if (failed) {
    return (
      <div role="alert" className="grid justify-items-start gap-2 text-sm text-destructive">
        {errorMessage(t, failed)}
        <Button
          variant="outline"
          onClick={() => {
            void Promise.all([store.refetch(), exceptions.refetch()]);
          }}
        >
          {t('common:retry')}
        </Button>
      </div>
    );
  }
  if (!today || !exceptions.data) {
    return <p className="text-muted-foreground">{t('common:loading')}</p>;
  }

  const dateFormat = new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const items = [...exceptions.data].sort((a, b) => a.date.localeCompare(b.date));

  const removeException = async (date: string): Promise<void> => {
    setError(null);
    try {
      await remove.mutateAsync(date);
      toast.success(t('app:staffing.exceptionDeleted'));
    } catch (caught) {
      setError(errorMessage(t, caught));
    }
  };

  return (
    <section className="grid gap-3" aria-labelledby="staffing-exceptions">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="staffing-exceptions" className="text-lg font-medium">
          {t('scheduling:staffing.exceptions')}
        </h2>
        {readOnly ? null : (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setEditing('new');
            }}
          >
            {t('scheduling:staffing.addException')}
          </Button>
        )}
      </div>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('app:staffing.exceptionNone')}</p>
      ) : (
        <ul className="grid gap-2">
          {items.map((exception) => {
            const label = dateFormat.format(new Date(`${exception.date}T00:00:00Z`));
            return (
              <li
                key={exception.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3 text-sm"
              >
                <div className="grid gap-0.5">
                  <span className="font-medium">{label}</span>
                  <span className="text-muted-foreground">
                    {exception.mode === 'closed'
                      ? t('app:staffing.closedDay')
                      : exception.items
                          .map(
                            (window) =>
                              `${window.startTime}–${window.endTime} · ${String(window.headcount)}×`,
                          )
                          .join(', ')}
                  </span>
                  {exception.note ? <span>{exception.note}</span> : null}
                </div>
                {readOnly ? null : (
                  <div className="flex gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setEditing(exception);
                      }}
                    >
                      {t('app:staffing.exceptionEdit')}
                      <span className="sr-only"> {label}</span>
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={remove.isPending}
                      onClick={() => void removeException(exception.date)}
                    >
                      {t('app:staffing.exceptionDelete')}
                      <span className="sr-only"> {label}</span>
                    </Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {editing ? (
        <ExceptionDialog
          businessId={businessId}
          storeId={storeId}
          today={today}
          initial={editing === 'new' ? null : editing}
          onClose={() => {
            setEditing(null);
          }}
        />
      ) : null}
    </section>
  );
}
