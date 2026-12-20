import { ApiError, type Absence } from '@kvnann/gastroflow-contracts';
import { useState } from 'react';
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
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { errorMessage } from '@/features/auth/auth-errors';
import { isVersionConflict } from '@/features/shifts/shift-errors';
import { useAbsenceFeedback } from './use-absence-feedback';
import { useAbsenceWrites } from './use-absence-queries';

function ReasonDialog({
  title,
  label,
  required,
  confirm,
  destructive,
  pending,
  failure,
  onCancel,
  onConfirm,
}: {
  title: string;
  label: string;
  required: boolean;
  confirm: string;
  destructive: boolean;
  pending: boolean;
  failure: string | null;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
}) {
  const { t } = useTranslation('common');
  const [reason, setReason] = useState('');
  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next) onCancel();
      }}
    >
      <DialogContent>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            onConfirm(reason.trim());
          }}
        >
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="absence-reason">{label}</Label>
            <Input
              id="absence-reason"
              value={reason}
              maxLength={200}
              required={required}
              onChange={(event) => {
                setReason(event.target.value);
              }}
            />
          </div>
          {failure && (
            <p role="alert" className="text-sm text-destructive">
              {failure}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onCancel}>
              {t('cancel')}
            </Button>
            <Button
              type="submit"
              variant={destructive ? 'destructive' : 'default'}
              disabled={pending}
            >
              {confirm}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

type Dialogs =
  | { kind: 'reject'; absence: Absence }
  | { kind: 'cancel'; absence: Absence }
  | { kind: 'exceeded'; absence: Absence }
  | null;

/**
 * Approve and reject for a requested absence, cancel for an approved one. A balance that would go
 * below zero asks for a confirmation first and is then approved with `allowNegative`.
 */
export function AbsenceDecisions({
  businessId,
  storeId,
  absence,
  onDone,
}: {
  businessId: string;
  storeId: string;
  absence: Absence;
  onDone?: () => void;
}) {
  const { t } = useTranslation(['absences', 'app', 'common', 'errors']);
  const { decide } = useAbsenceWrites(businessId, storeId);
  const report = useAbsenceFeedback(businessId, storeId);
  const [dialog, setDialog] = useState<Dialogs>(null);
  const [failure, setFailure] = useState<string | null>(null);

  const run = async (
    decision: Parameters<typeof decide.mutateAsync>[0],
    message: string,
  ): Promise<void> => {
    setFailure(null);
    try {
      const result = await decide.mutateAsync(decision);
      setDialog(null);
      onDone?.();
      await report(message, result);
    } catch (caught) {
      if (
        decision.kind === 'approve' &&
        caught instanceof ApiError &&
        caught.code === 'VACATION_BALANCE_EXCEEDED'
      ) {
        setDialog({ kind: 'exceeded', absence });
        return;
      }
      setFailure(isVersionConflict(caught) ? t('app:absences.conflict') : errorMessage(t, caught));
    }
  };

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap gap-2">
        {absence.status === 'requested' && (
          <>
            <Button
              type="button"
              size="sm"
              disabled={decide.isPending}
              aria-label={`${t('absences:queue.approve')}: ${absence.member.firstName} ${absence.member.lastName}`}
              onClick={() => {
                void run({ kind: 'approve', absence }, t('app:absences.approved'));
              }}
            >
              {t('absences:queue.approve')}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              aria-label={`${t('absences:queue.reject')}: ${absence.member.firstName} ${absence.member.lastName}`}
              onClick={() => {
                setFailure(null);
                setDialog({ kind: 'reject', absence });
              }}
            >
              {t('absences:queue.reject')}
            </Button>
          </>
        )}
        {absence.status === 'approved' && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => {
              setFailure(null);
              setDialog({ kind: 'cancel', absence });
            }}
          >
            {t('absences:dialog.cancel')}
          </Button>
        )}
      </div>
      {failure && dialog === null && (
        <p role="alert" className="text-sm text-destructive">
          {failure}
        </p>
      )}
      {dialog?.kind === 'reject' && (
        <ReasonDialog
          title={t('absences:queue.reject')}
          label={t('absences:queue.rejectReason')}
          required={false}
          confirm={t('absences:queue.reject')}
          destructive
          pending={decide.isPending}
          failure={failure}
          onCancel={() => {
            setDialog(null);
          }}
          onConfirm={(reason) => {
            void run(
              { kind: 'reject', absence, reason: reason === '' ? null : reason },
              t('app:absences.rejected'),
            );
          }}
        />
      )}
      {dialog?.kind === 'cancel' && (
        <ReasonDialog
          title={t('absences:dialog.cancel')}
          label={t('app:absences.cancelReason')}
          required
          confirm={t('absences:dialog.cancel')}
          destructive
          pending={decide.isPending}
          failure={failure}
          onCancel={() => {
            setDialog(null);
          }}
          onConfirm={(reason) => {
            if (reason === '') {
              setFailure(t('errors:VALIDATION_FAILED'));
              return;
            }
            void run({ kind: 'cancel', absence, reason }, t('app:absences.cancelled'));
          }}
        />
      )}
      <AlertDialog
        open={dialog?.kind === 'exceeded'}
        onOpenChange={(next) => {
          if (!next) setDialog(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('errors:VACATION_BALANCE_EXCEEDED')}</AlertDialogTitle>
            <AlertDialogDescription>{t('app:absences.exceededConfirm')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('common:cancel')}</AlertDialogCancel>
            <Button
              type="button"
              disabled={decide.isPending}
              onClick={() => {
                void run(
                  { kind: 'approve', absence, allowNegative: true },
                  t('app:absences.approved'),
                );
              }}
            >
              {t('app:absences.approveAnyway')}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
