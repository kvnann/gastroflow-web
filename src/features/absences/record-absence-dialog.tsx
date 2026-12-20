import {
  ApiError,
  createAbsenceRequestSchema,
  type AbsenceType,
} from '@kvnann/gastroflow-contracts';
import { addDays, todayIn } from '@kvnann/gastroflow-domain';
import { useQuery } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useAccess } from '@/features/access/use-access';
import { errorMessage } from '@/features/auth/auth-errors';
import { useMemberships } from '@/features/context/use-memberships';
import { planViewQuery } from '@/features/shifts/use-shift-queries';
import { storeQuery } from '@/features/stores/use-store-queries';
import { useAbsenceFeedback } from './use-absence-feedback';
import { useAbsenceWrites } from './use-absence-queries';
import { VacationPreviewNote } from './vacation-preview-note';

const selectClass =
  'h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs dark:bg-input/30';
const types: AbsenceType[] = ['vacation', 'sick', 'unpaid', 'other'];

/** A manager enters an absence for a member; it is approved at once. */
export function RecordAbsenceDialog({
  businessId,
  storeId,
}: {
  businessId: string;
  storeId: string;
}) {
  const { t } = useTranslation(['absences', 'app', 'common', 'errors']);
  const access = useAccess();
  const { data: memberships } = useMemberships();
  const { data: store } = useQuery(storeQuery(businessId, storeId));
  const today = store ? todayIn(store.timezone) : null;
  const plan = useQuery({
    ...planViewQuery(businessId, storeId, {
      from: today ?? '',
      to: today ? addDays(today, 27) : '',
    }),
    enabled: today !== null,
  });
  const { record } = useAbsenceWrites(businessId, storeId);
  const report = useAbsenceFeedback(businessId, storeId);
  const ownMemberId =
    memberships?.find((membership) => membership.business.id === businessId)?.memberId ?? null;
  const [open, setOpen] = useState(false);
  const [memberId, setMemberId] = useState('');
  const [type, setType] = useState<AbsenceType>('vacation');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [paid, setPaid] = useState(true);
  const [note, setNote] = useState('');
  const [failure, setFailure] = useState<string | null>(null);
  const [exceeded, setExceeded] = useState(false);

  // Managers cannot record absences for themselves; owners can.
  const people = (plan.data?.roster ?? []).filter(
    (entry) => entry.active && (access.isOwner || entry.memberId !== ownMemberId),
  );

  const submit = async (allowNegative: boolean): Promise<void> => {
    setFailure(null);
    const body = {
      memberId,
      type,
      from,
      to,
      note: note.trim() === '' ? null : note.trim(),
      ...(type === 'other' ? { paid } : {}),
      ...(allowNegative ? { allowNegative: true } : {}),
    };
    if (!createAbsenceRequestSchema.safeParse(body).success) {
      setFailure(t('errors:VALIDATION_FAILED'));
      return;
    }
    try {
      const result = await record.mutateAsync(body);
      setOpen(false);
      setExceeded(false);
      await report(t('app:absences.recorded'), result);
    } catch (caught) {
      if (caught instanceof ApiError && caught.code === 'VACATION_BALANCE_EXCEEDED') {
        setExceeded(true);
        return;
      }
      setFailure(errorMessage(t, caught));
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button">
          <Plus aria-hidden />
          {t('absences:dialog.title')}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <form
          className="grid gap-4"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void submit(false);
          }}
        >
          <DialogHeader>
            <DialogTitle>{t('absences:dialog.title')}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="record-member">{t('absences:dialog.member')}</Label>
            <select
              id="record-member"
              className={selectClass}
              value={memberId}
              onChange={(event) => {
                setMemberId(event.target.value);
              }}
            >
              <option value="" />
              {people.map((person) => (
                <option key={person.memberId} value={person.memberId}>
                  {person.firstName} {person.lastName}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-2">
            <Label htmlFor="record-type">{t('absences:dialog.type')}</Label>
            <select
              id="record-type"
              className={selectClass}
              value={type}
              onChange={(event) => {
                setType(event.target.value as AbsenceType);
              }}
            >
              {types.map((value) => (
                <option key={value} value={value}>
                  {t(`absences:type.${value}`)}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-2">
              <Label htmlFor="record-from">{t('absences:dialog.from')}</Label>
              <Input
                id="record-from"
                type="date"
                value={from}
                onChange={(event) => {
                  setFrom(event.target.value);
                }}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="record-to">{t('absences:dialog.to')}</Label>
              <Input
                id="record-to"
                type="date"
                value={to}
                onChange={(event) => {
                  setTo(event.target.value);
                }}
              />
            </div>
          </div>
          {type === 'other' && (
            <div className="flex items-center gap-2">
              <input
                id="record-paid"
                type="checkbox"
                checked={paid}
                onChange={(event) => {
                  setPaid(event.target.checked);
                }}
              />
              <Label htmlFor="record-paid">{t('app:absences.paid')}</Label>
            </div>
          )}
          {type === 'vacation' && memberId !== '' && (
            <VacationPreviewNote
              businessId={businessId}
              memberId={memberId}
              region={store?.region}
              from={from}
              to={to}
            />
          )}
          <div className="grid gap-2">
            <Label htmlFor="record-note">{t('absences:dialog.note')}</Label>
            <Input
              id="record-note"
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
          {exceeded && (
            <div role="alert" className="grid gap-2 rounded-md border p-3 text-sm">
              <p>
                {t('errors:VACATION_BALANCE_EXCEEDED')} {t('app:absences.exceededConfirm')}
              </p>
              <div>
                <Button
                  type="button"
                  size="sm"
                  disabled={record.isPending}
                  onClick={() => {
                    void submit(true);
                  }}
                >
                  {t('app:absences.recordAnyway')}
                </Button>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setOpen(false);
              }}
            >
              {t('common:cancel')}
            </Button>
            <Button type="submit" disabled={record.isPending}>
              {t('absences:dialog.submit')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
