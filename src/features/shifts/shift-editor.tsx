import {
  ApiError,
  createShiftRequestSchema,
  defaultSchedulingSettings,
  type CreateShiftRequest,
  type PlanView,
  type SchedulingSettings,
  type Shift,
} from '@kvnann/gastroflow-contracts';
import {
  isMinor,
  isoWeekday,
  laborRulesFor,
  minutesOfDay,
  shiftInterval,
  suggestedBreakMinutes,
  timeOfMinutes,
  type LaborViolation,
} from '@kvnann/gastroflow-domain';
import { resolveLocale } from '@kvnann/gastroflow-i18n';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatMinutesAsHours, formatViolation } from '@/lib/time-format';
import { isVersionConflict, shiftErrorText, violationsOf } from './shift-errors';
import { TimeBar } from './time-bar';
import type { useShiftMutations } from './use-shift-queries';
import { previewViolations } from './use-violation-preview';
import { ViolationBadge } from './violation-badge';

/** What the editor works on: an existing shift, or a new one for a day and row. */
export type EditorTarget =
  { mode: 'edit'; shiftId: string } | { mode: 'create'; date: string; memberId: string | null };

interface Draft {
  date: string;
  startTime: string;
  endTime: string;
  breakMinutes: string;
  description: string;
  assigneeMemberId: string | null;
}

const defaultStart = '09:00';

function draftOf(shift: Shift): Draft {
  return {
    date: shift.date,
    startTime: shift.startTime,
    endTime: shift.endTime,
    breakMinutes: String(shift.plannedBreakMinutes),
    description: shift.description ?? '',
    assigneeMemberId: shift.assigneeMemberId,
  };
}

/** A new shift starts when the store opens that day (or at 09:00) and is as long as the minimum. */
function newDraft(
  target: { date: string; memberId: string | null },
  settings: Pick<SchedulingSettings, 'openingHours' | 'minShiftMinutes'> | undefined,
): Draft {
  const opens = settings?.openingHours.find(
    (hours) => hours.weekday === isoWeekday(target.date),
  )?.opens;
  const startTime = opens ?? defaultStart;
  const length = settings?.minShiftMinutes ?? defaultSchedulingSettings.minShiftMinutes;
  return {
    date: target.date,
    startTime,
    endTime: timeOfMinutes((minutesOfDay(startTime) + length) % 1440),
    breakMinutes: '0',
    description: '',
    assigneeMemberId: target.memberId,
  };
}

function toBody(draft: Draft): CreateShiftRequest {
  const description = draft.description.trim();
  return {
    date: draft.date,
    startTime: draft.startTime,
    endTime: draft.endTime,
    plannedBreakMinutes: Number(draft.breakMinutes),
    description: description === '' ? null : description,
    assigneeMemberId: draft.assigneeMemberId,
  };
}

const selectClass =
  'h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-50 dark:bg-input/30';

interface EditorProps {
  target: EditorTarget | null;
  view: PlanView;
  country: string | undefined;
  settings: SchedulingSettings | undefined;
  mutations: ReturnType<typeof useShiftMutations>;
  onClose: () => void;
}

/** Dialog to create, change, assign and delete one shift. */
export function ShiftEditor(props: EditorProps) {
  const { target } = props;
  const key =
    target === null
      ? 'closed'
      : target.mode === 'edit'
        ? target.shiftId
        : `new:${target.date}:${target.memberId ?? 'open'}`;
  // State such as a refused save belongs to one target and is dropped when another one opens.
  return <EditorDialog key={key} {...props} />;
}

function EditorDialog({ target, view, ...rest }: EditorProps) {
  const { onClose } = rest;
  const [error, setError] = useState<unknown>(null);
  const shift =
    target?.mode === 'edit'
      ? view.shifts.find((candidate) => candidate.id === target.shiftId)
      : undefined;
  const missing = target?.mode === 'edit' && shift === undefined;
  useEffect(() => {
    // Deleted by someone else, or removed by a refetch after a conflict.
    if (missing) onClose();
  }, [missing, onClose]);
  const { t } = useTranslation('shifts');
  if (target === null || missing) return null;
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{t(shift ? 'editor.editTitle' : 'editor.createTitle')}</DialogTitle>
          <DialogDescription className="sr-only">
            {t(shift ? 'editor.editTitle' : 'editor.createTitle')}
          </DialogDescription>
        </DialogHeader>
        <EditorForm
          // Keyed by id only: a newer server version must not discard what the user is typing.
          key={shift?.id ?? 'new'}
          target={target}
          shift={shift}
          view={view}
          error={error}
          onError={setError}
          {...rest}
        />
      </DialogContent>
    </Dialog>
  );
}

function EditorForm({
  target,
  shift,
  view,
  country,
  settings,
  mutations,
  onClose,
  error,
  onError: setError,
}: EditorProps & {
  shift: Shift | undefined;
  target: EditorTarget;
  error: unknown;
  onError: (error: unknown) => void;
}) {
  const { t, i18n } = useTranslation(['shifts', 'common', 'app']);
  const locale = resolveLocale(i18n.language);
  const [draft, setDraft] = useState<Draft>(() =>
    shift
      ? draftOf(shift)
      : newDraft(
          target.mode === 'create' ? target : { date: view.today, memberId: null },
          settings,
        ),
  );
  // The server copy the draft started from; saves carry its version so the server detects conflicts.
  const [base, setBase] = useState<Shift | undefined>(shift);
  const dirty = base !== undefined && JSON.stringify(draftOf(base)) !== JSON.stringify(draft);
  if (shift && base && shift.version !== base.version && !dirty) {
    setBase(shift);
    setDraft(draftOf(shift));
  }
  const stale = shift !== undefined && base !== undefined && shift.version !== base.version;
  const [confirmDelete, setConfirmDelete] = useState(false);
  const pending =
    mutations.create.isPending || mutations.update.isPending || mutations.remove.isPending;

  const change = (next: Partial<Draft>): void => {
    setError(null);
    setDraft((current) => ({ ...current, ...next }));
  };

  const interval = shiftInterval(draft, view.timezone);
  const breakMinutes = Number(draft.breakMinutes);
  // A wall-clock time the clocks skip has no length; say so instead of just blocking the save.
  const inGap = interval === null && draft.startTime !== '' && draft.endTime !== '';
  const parsed = createShiftRequestSchema.safeParse(toBody(draft));
  const valid = parsed.success && interval !== null && draft.breakMinutes !== '';

  const people = useMemo(
    () =>
      view.roster
        .filter((entry) => entry.active || entry.memberId === shift?.assigneeMemberId)
        .sort((a, b) =>
          `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`),
        ),
    [view.roster, shift?.assigneeMemberId],
  );

  const unchanged = base !== undefined && !dirty;
  const live: LaborViolation[] = useMemo(() => {
    if (shift && unchanged) return shift.violations;
    if (!country || !valid) return [];
    return previewViolations(
      view,
      {
        shift: {
          id: shift?.id ?? 'new',
          storeId: shift?.storeId ?? '',
          startTime: draft.startTime,
          endTime: draft.endTime,
          plannedBreakMinutes: breakMinutes,
        },
        date: draft.date,
        assigneeMemberId: draft.assigneeMemberId,
      },
      country,
    );
  }, [shift, unchanged, country, valid, view, draft, breakMinutes]);
  const refused = violationsOf(error);
  const shown = refused.length > 0 ? refused : live;

  const suggestion = useMemo(() => {
    if (!country || !interval) return null;
    try {
      const rules = laborRulesFor(country, draft.date);
      const birthDate =
        view.roster.find((entry) => entry.memberId === draft.assigneeMemberId)?.birthDate ?? null;
      const minor = birthDate !== null && isMinor(birthDate, draft.date);
      return suggestedBreakMinutes(interval.minutes, minor, rules);
    } catch (caught) {
      if (caught instanceof RangeError) return null;
      throw caught;
    }
  }, [country, interval, draft.date, draft.assigneeMemberId, view.roster]);

  const fail = (caught: unknown): void => {
    setError(caught);
  };

  const save = (): void => {
    if (!parsed.success) {
      setError(new ApiError(422, 'VALIDATION_FAILED'));
      return;
    }
    setError(null);
    const body = parsed.data;
    if (!shift) {
      mutations.create.mutate(body, { onSuccess: onClose, onError: fail });
      return;
    }
    const origin = base ?? shift;
    const patch = Object.fromEntries(
      Object.entries(body).filter(([key, value]) => origin[key as keyof Shift] !== value),
    );
    if (Object.keys(patch).length === 0) {
      onClose();
      return;
    }
    mutations.update.mutate(
      { shift, patch, version: origin.version, quiet: true },
      { onSuccess: onClose, onError: fail },
    );
  };

  const remove = (): void => {
    if (!shift) return;
    setConfirmDelete(false);
    mutations.remove.mutate(shift, { onSuccess: onClose, onError: fail });
  };

  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="shift-date">{t('shifts:editor.date')}</Label>
          <Input
            id="shift-date"
            type="date"
            required
            min={view.today}
            value={draft.date}
            onChange={(event) => {
              change({ date: event.target.value });
            }}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="shift-member">{t('shifts:editor.member')}</Label>
          <select
            id="shift-member"
            className={selectClass}
            value={draft.assigneeMemberId ?? ''}
            onChange={(event) => {
              change({ assigneeMemberId: event.target.value === '' ? null : event.target.value });
            }}
          >
            <option value="">{t('shifts:editor.openShift')}</option>
            {people.map((entry) => (
              <option key={entry.memberId} value={entry.memberId}>
                {entry.firstName} {entry.lastName}
              </option>
            ))}
          </select>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="shift-start">{t('shifts:editor.start')}</Label>
          <Input
            id="shift-start"
            type="time"
            step={900}
            required
            value={draft.startTime}
            onChange={(event) => {
              change({ startTime: event.target.value });
            }}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="shift-end">{t('shifts:editor.end')}</Label>
          <Input
            id="shift-end"
            type="time"
            step={900}
            required
            value={draft.endTime}
            onChange={(event) => {
              change({ endTime: event.target.value });
            }}
          />
        </div>
      </div>

      <TimeBar
        date={draft.date}
        timeZone={view.timezone}
        startTime={draft.startTime}
        endTime={draft.endTime}
        onChange={(next) => {
          change(next);
        }}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="grid gap-1.5">
          <Label htmlFor="shift-break">{t('shifts:editor.break')}</Label>
          <Input
            id="shift-break"
            type="number"
            inputMode="numeric"
            min={0}
            step={5}
            value={draft.breakMinutes}
            onChange={(event) => {
              change({ breakMinutes: event.target.value });
            }}
          />
          {suggestion !== null && (
            <Button
              type="button"
              variant="link"
              size="xs"
              className="justify-self-start px-0"
              onClick={() => {
                change({ breakMinutes: String(suggestion) });
              }}
            >
              {t('shifts:editor.suggestedBreak', { minutes: suggestion })}
            </Button>
          )}
        </div>
        <p className="self-end text-sm text-muted-foreground" aria-live="polite">
          {interval
            ? formatMinutesAsHours(
                Math.max(0, interval.minutes - (Number.isFinite(breakMinutes) ? breakMinutes : 0)),
                locale,
              )
            : ''}
        </p>
      </div>

      <div className="grid gap-1.5">
        <Label htmlFor="shift-note">{t('shifts:editor.note')}</Label>
        <Input
          id="shift-note"
          value={draft.description}
          maxLength={500}
          onChange={(event) => {
            change({ description: event.target.value });
          }}
        />
      </div>

      {shown.length > 0 && (
        <section aria-label={t('shifts:editor.conflicts')} className="grid gap-1">
          <h3 className="text-sm font-medium">{t('shifts:editor.conflicts')}</h3>
          <ul className="grid gap-1 text-sm">
            {shown.map((violation, index) => (
              <li key={violation.code + String(index)} className="flex items-start gap-2">
                <ViolationBadge violations={[violation]} />
                <span>{formatViolation(t, violation, locale)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {inGap && (
        <p role="alert" className="text-sm text-destructive">
          {t('app:shiftPlan.invalidTime')}
        </p>
      )}
      {stale || isVersionConflict(error) ? (
        <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-destructive">
          <p>{t('shifts:editor.conflict')}</p>
          {shift && stale && (
            <Button
              type="button"
              variant="link"
              size="xs"
              onClick={() => {
                setError(null);
                setBase(shift);
                setDraft(draftOf(shift));
              }}
            >
              {t('app:shiftPlan.loadLatest')}
            </Button>
          )}
        </div>
      ) : (
        error !== null &&
        refused.length === 0 && (
          <p role="alert" className="text-sm text-destructive">
            {shiftErrorText(t, error)}
          </p>
        )
      )}

      <DialogFooter className="gap-2 sm:justify-between">
        {shift ? (
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={() => {
              setConfirmDelete(true);
            }}
          >
            {t('shifts:editor.delete')}
          </Button>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            {t('common:cancel')}
          </Button>
          <Button type="submit" disabled={!valid || pending}>
            {t('common:save')}
          </Button>
        </div>
      </DialogFooter>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('shifts:editor.delete')}</AlertDialogTitle>
            <AlertDialogDescription>{t('shifts:editor.deleteConfirm')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel asChild>
              <Button variant="outline">{t('common:cancel')}</Button>
            </AlertDialogCancel>
            <Button variant="destructive" onClick={remove}>
              {t('shifts:editor.delete')}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </form>
  );
}
