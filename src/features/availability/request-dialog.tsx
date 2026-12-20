import {
  createAvailabilityRequestSchema,
  type AvailabilityRequest,
} from '@kvnann/gastroflow-contracts';
import { addDays, isoWeekday, localDateTime, toInstant } from '@kvnann/gastroflow-domain';
import { useState } from 'react';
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
import { errorMessage } from '@/features/auth/auth-errors';
import { isVersionConflict } from '@/features/shifts/shift-errors';
import { useAvailabilityRequestMutations } from './use-availability-queries';

const selectClass =
  'h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs dark:bg-input/30';
const weekOptions = [1, 2, 3, 4, 5, 6];
const defaultDeadlineTime = '18:00';

/** Creates a request, or moves the deadline and note of an existing one. */
export function RequestDialog({
  businessId,
  storeId,
  storeZone,
  request,
  open,
  onClose,
}: {
  businessId: string;
  storeId: string;
  storeZone: string;
  /** Set to edit that request; omit to create a new one. */
  request?: AvailabilityRequest;
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation(['availability', 'app', 'common', 'errors']);
  const { create, update } = useAvailabilityRequestMutations(businessId, storeId);
  const current = request ? localDateTime(new Date(request.deadline), storeZone) : null;
  const [from, setFrom] = useState('');
  const [weeks, setWeeks] = useState(2);
  const [deadlineDate, setDeadlineDate] = useState(current?.date ?? '');
  const [deadlineTime, setDeadlineTime] = useState(current?.time ?? defaultDeadlineTime);
  const [note, setNote] = useState(request?.note ?? '');
  const [failure, setFailure] = useState<string | null>(null);
  const pending = create.isPending || update.isPending;

  const submit = async (): Promise<void> => {
    setFailure(null);
    if (deadlineDate === '' || deadlineTime === '') {
      setFailure(t('app:availability.errors.deadline'));
      return;
    }
    const deadline = toInstant(deadlineDate, deadlineTime, storeZone).toISOString();
    const trimmed = note.trim() === '' ? null : note.trim();
    try {
      if (request) {
        await update.mutateAsync({
          request,
          body: { deadline, note: trimmed, version: request.version },
        });
      } else {
        if (from === '' || isoWeekday(from) !== 1) {
          setFailure(t('app:availability.errors.monday'));
          return;
        }
        const body = { from, to: addDays(from, weeks * 7 - 1), deadline, note: trimmed };
        if (!createAvailabilityRequestSchema.safeParse(body).success) {
          setFailure(t('errors:VALIDATION_FAILED'));
          return;
        }
        await create.mutateAsync(body);
      }
      toast.success(t('app:availability.dialog.saved'));
      onClose();
    } catch (caught) {
      setFailure(
        isVersionConflict(caught) ? t('app:availability.errors.conflict') : errorMessage(t, caught),
      );
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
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
            <DialogTitle>
              {request ? t('app:availability.dialog.editTitle') : t('availability:requests.create')}
            </DialogTitle>
            <DialogDescription>
              {request?.status === 'closed'
                ? t('app:availability.dialog.reopenHint')
                : t('app:availability.dialog.description')}
            </DialogDescription>
          </DialogHeader>
          {!request && (
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-2">
                <Label htmlFor="availability-from">{t('app:availability.dialog.startWeek')}</Label>
                <Input
                  id="availability-from"
                  type="date"
                  value={from}
                  onChange={(event) => {
                    setFrom(event.target.value);
                  }}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="availability-weeks">{t('app:availability.dialog.weeks')}</Label>
                <select
                  id="availability-weeks"
                  className={selectClass}
                  value={weeks}
                  onChange={(event) => {
                    setWeeks(Number(event.target.value));
                  }}
                >
                  {weekOptions.map((count) => (
                    <option key={count} value={count}>
                      {count}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-2">
              <Label htmlFor="availability-deadline-date">
                {t('app:availability.dialog.deadlineDate')}
              </Label>
              <Input
                id="availability-deadline-date"
                type="date"
                value={deadlineDate}
                onChange={(event) => {
                  setDeadlineDate(event.target.value);
                }}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="availability-deadline-time">
                {t('app:availability.dialog.deadlineTime')}
              </Label>
              <Input
                id="availability-deadline-time"
                type="time"
                value={deadlineTime}
                onChange={(event) => {
                  setDeadlineTime(event.target.value);
                }}
              />
            </div>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="availability-request-note">{t('app:availability.form.note')}</Label>
            <Input
              id="availability-request-note"
              value={note}
              maxLength={500}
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
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              {t('common:cancel')}
            </Button>
            <Button type="submit" disabled={pending}>
              {t('common:save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
