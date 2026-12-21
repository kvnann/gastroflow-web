import type { TimeEntry } from '@kvnann/gastroflow-contracts';
import { todayIn } from '@kvnann/gastroflow-domain';
import { useQuery } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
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
import { useAccess } from '@/features/access/use-access';
import { planViewQuery } from '@/features/shifts/use-shift-queries';
import {
  empty,
  fromEntry,
  maxBreaks,
  toRequest,
  type BreakState,
  type CorrectionFormState,
  type CorrectionKind,
  type FormIssue,
} from './correction-form-state';
import { areaClass, selectClass, timeErrorText } from './time-errors';
import { useCreateCorrection, useMonthCloses } from './use-time-tracking-queries';

interface Props {
  businessId: string;
  storeId: string;
  timeZone: string;
  mode: CorrectionKind;
  /** The entry being corrected (`adjust`, `void`); the latest copy, so its version is current. */
  entry?: TimeEntry | undefined;
  /** Day the new entry starts on (`add`). */
  date?: string | undefined;
  /** The entry is no longer in the list (someone else changed it); retrying would send a stale version. */
  gone?: boolean;
  onClose: () => void;
}

function span(state: CorrectionFormState): string {
  const nextDay = state.endTime !== '' && state.endDate !== state.startDate;
  return `${state.startTime || '–'}–${state.endTime || '–'}${nextDay ? ' (+1)' : ''}`;
}

function BreakFields({
  index,
  value,
  disabled,
  issue,
  onChange,
  onRemove,
}: {
  index: number;
  value: BreakState;
  disabled: boolean;
  issue: string | null;
  onChange: (next: BreakState) => void;
  onRemove: () => void;
}) {
  const { t } = useTranslation(['timeTracking', 'app']);
  const n = String(index + 1);
  const label = (part: string) =>
    `${t('app:timeTracking.correction.pause', { n })} ${t(`timeTracking:correction.${part}`)}`;
  const field = (key: keyof BreakState, name: string, type: 'date' | 'time') => (
    <Input
      type={type}
      aria-label={`${name} ${t(`app:timeTracking.correction.${type}`)}`}
      value={value[key]}
      disabled={disabled}
      onChange={(event) => {
        onChange({ ...value, [key]: event.target.value });
      }}
    />
  );
  return (
    <div className="grid gap-1">
      <div className="grid grid-cols-[1fr_1fr_1fr_1fr_auto] items-center gap-1">
        {field('startDate', label('start'), 'date')}
        {field('startTime', label('start'), 'time')}
        {field('endDate', label('end'), 'date')}
        {field('endTime', label('end'), 'time')}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          disabled={disabled}
          aria-label={t('app:timeTracking.correction.removePause', { n })}
          onClick={onRemove}
        >
          <Trash2 aria-hidden />
        </Button>
      </div>
      {issue && <p className="text-sm text-destructive">{issue}</p>}
    </div>
  );
}

/**
 * Corrects, adds or voids a time entry with a mandatory reason. Times are entered in the store's
 * zone. A locked month is refused for managers here already; the server stays the authority.
 */
export function CorrectionDialog({
  businessId,
  storeId,
  timeZone,
  mode,
  entry,
  date,
  gone = false,
  onClose,
}: Props) {
  const { t } = useTranslation(['timeTracking', 'app', 'common']);
  const access = useAccess();
  const save = useCreateCorrection(businessId, storeId);
  const [state, setState] = useState<CorrectionFormState>(() =>
    entry ? fromEntry(entry, timeZone, mode) : empty(date ?? todayIn(timeZone)),
  );
  const [memberId, setMemberId] = useState('');
  const [issues, setIssues] = useState<FormIssue[]>([]);
  const [failure, setFailure] = useState<string | null>(null);

  const today = todayIn(timeZone);
  const people = useQuery({
    ...planViewQuery(businessId, storeId, { from: today, to: today }),
    enabled: mode === 'add',
  });
  const closes = useMonthCloses(businessId, storeId, Number(state.startDate.slice(0, 4)) || 0);
  const lockedMonth =
    closes.data?.find((status) => status.month === state.startDate.slice(0, 7))?.status ===
    'locked';
  const entryLocked = entry?.locked ?? false;
  const locked = lockedMonth || entryLocked;
  // Fields follow the entry's own month; moving the date into a locked month only blocks saving.
  const blocked = entryLocked && !access.isOwner;
  const saveBlocked = locked && !access.isOwner;
  const submitting = useRef(false);
  const goneRef = useRef(gone);
  const closeChanged = (): void => {
    toast.error(t('app:timeTracking.entryChanged'));
    onClose();
  };
  useEffect(() => {
    goneRef.current = gone;
    // While a save is in flight its own refetch can drop the entry; the save's outcome decides.
    if (gone && !submitting.current) closeChanged();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reacts to the entry leaving the list only
  }, [gone]);

  const update = (patch: Partial<CorrectionFormState>): void => {
    setState((current) => ({ ...current, ...patch }));
  };
  const issueText = (field: string): string | null => {
    const found = issues.find((issue) => issue.field === field);
    return found ? t(`app:timeTracking.correction.errors.${found.code}`) : null;
  };

  const submit = async (): Promise<void> => {
    setFailure(null);
    const result = toRequest(state, {
      timeZone,
      entryKey: entry?.key,
      version: entry?.version,
      memberId,
    });
    if (mode === 'add' && memberId === '') {
      setIssues([{ field: 'member', code: 'invalid' }]);
      return;
    }
    if (!result.ok) {
      setIssues(result.issues);
      return;
    }
    setIssues([]);
    submitting.current = true;
    try {
      await save.mutateAsync(result.request);
      toast.success(t('timeTracking:correction.saved'));
      onClose();
    } catch (caught) {
      if (goneRef.current) {
        closeChanged();
        return;
      }
      setFailure(timeErrorText(t, caught));
    } finally {
      submitting.current = false;
    }
  };

  const timesDisabled = mode === 'void' || blocked;
  const dateTime = (
    label: string,
    dateKey: 'startDate' | 'endDate',
    timeKey: 'startTime' | 'endTime',
    field: 'start' | 'end',
  ) => {
    const error = issueText(field);
    return (
      <div className="grid gap-1">
        <Label>{label}</Label>
        <div className="grid grid-cols-2 gap-2">
          <Input
            type="date"
            aria-label={`${label} ${t('app:timeTracking.correction.date')}`}
            value={state[dateKey]}
            disabled={timesDisabled}
            onChange={(event) => {
              // The end date follows the start date until it has been set apart from it.
              update(
                dateKey === 'startDate' && state.endDate === state.startDate
                  ? { startDate: event.target.value, endDate: event.target.value }
                  : { [dateKey]: event.target.value },
              );
            }}
          />
          <Input
            type="time"
            aria-label={`${label} ${t('app:timeTracking.correction.time')}`}
            value={state[timeKey]}
            disabled={timesDisabled}
            aria-invalid={error !== null}
            onChange={(event) => {
              update({ [timeKey]: event.target.value });
            }}
          />
        </div>
        {error && <p className="text-sm text-destructive">{error}</p>}
      </div>
    );
  };

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent>
        <form
          className="grid gap-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <DialogHeader>
            <DialogTitle>{t(`timeTracking:correction.kind.${mode}`)}</DialogTitle>
            <DialogDescription>
              {entry
                ? `${entry.member.firstName} ${entry.member.lastName}`
                : t('timeTracking:correction.title')}
            </DialogDescription>
          </DialogHeader>
          {saveBlocked && (
            <p role="alert" className="rounded-md border p-2 text-sm">
              {t('app:timeTracking.correction.monthLocked')}
            </p>
          )}
          {locked && access.isOwner && (
            <p role="status" className="rounded-md border p-2 text-sm">
              {t('timeTracking:correction.postLockWarning')}
            </p>
          )}
          {mode === 'add' && (
            <div className="grid gap-1">
              <Label htmlFor="correction-member">{t('app:timeTracking.correction.member')}</Label>
              <select
                id="correction-member"
                className={selectClass}
                value={memberId}
                disabled={blocked}
                onChange={(event) => {
                  setMemberId(event.target.value);
                }}
              >
                <option value="" />
                {(people.data?.roster ?? [])
                  .filter((person) => person.active)
                  .map((person) => (
                    <option key={person.memberId} value={person.memberId}>
                      {person.firstName} {person.lastName}
                    </option>
                  ))}
              </select>
              {issueText('member') && (
                <p className="text-sm text-destructive">
                  {t('app:timeTracking.correction.memberRequired')}
                </p>
              )}
            </div>
          )}
          {mode !== 'void' && (
            <>
              {dateTime(t('timeTracking:correction.start'), 'startDate', 'startTime', 'start')}
              {dateTime(t('timeTracking:correction.end'), 'endDate', 'endTime', 'end')}
              <div className="grid gap-2">
                <Label>{t('timeTracking:entry.breaks')}</Label>
                {state.breaks.map((pause, index) => (
                  <BreakFields
                    key={index}
                    index={index}
                    value={pause}
                    disabled={blocked}
                    issue={issueText(`breaks.${String(index)}`)}
                    onChange={(next) => {
                      update({ breaks: state.breaks.map((old, i) => (i === index ? next : old)) });
                    }}
                    onRemove={() => {
                      update({ breaks: state.breaks.filter((_, i) => i !== index) });
                    }}
                  />
                ))}
                {state.breaks.length < maxBreaks && (
                  <div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={blocked}
                      onClick={() => {
                        update({
                          breaks: [
                            ...state.breaks,
                            {
                              startDate: state.startDate,
                              startTime: '',
                              endDate: state.startDate,
                              endTime: '',
                            },
                          ],
                        });
                      }}
                    >
                      <Plus aria-hidden />
                      {t('timeTracking:correction.addBreak')}
                    </Button>
                  </div>
                )}
              </div>
            </>
          )}
          {entry && (
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 text-sm">
              <dt className="text-muted-foreground">{t('app:timeTracking.correction.before')}</dt>
              <dd>{span(fromEntry(entry, timeZone))}</dd>
              {mode === 'adjust' && (
                <>
                  <dt className="text-muted-foreground">
                    {t('app:timeTracking.correction.after')}
                  </dt>
                  <dd>{span(state)}</dd>
                </>
              )}
            </dl>
          )}
          <div className="grid gap-1">
            <Label htmlFor="correction-reason">{t('timeTracking:correction.reason')}</Label>
            <textarea
              id="correction-reason"
              className={areaClass}
              value={state.reason}
              maxLength={500}
              disabled={blocked}
              aria-invalid={issueText('reason') !== null}
              onChange={(event) => {
                update({ reason: event.target.value });
              }}
            />
            {issueText('reason') && (
              <p className="text-sm text-destructive">{issueText('reason')}</p>
            )}
          </div>
          {issueText('form') && (
            <p role="alert" className="text-sm text-destructive">
              {issueText('form')}
            </p>
          )}
          {failure && (
            <p role="alert" className="text-sm text-destructive">
              {failure}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              {t('common:cancel')}
            </Button>
            <Button type="submit" disabled={saveBlocked || save.isPending}>
              {t('common:save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
