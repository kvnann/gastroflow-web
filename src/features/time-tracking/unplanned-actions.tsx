import type { TimeEntry } from '@kvnann/gastroflow-contracts';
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
import { Label } from '@/components/ui/label';
import { areaClass, timeErrorText } from './time-errors';
import { useDecideUnplanned } from './use-time-tracking-queries';

/** Approve or reject all pending unplanned minutes of an entry; a rejection needs a reason. */
export function UnplannedActions({
  businessId,
  storeId,
  entry,
}: {
  businessId: string;
  storeId: string;
  entry: TimeEntry;
}) {
  const { t } = useTranslation(['timeTracking', 'app', 'common']);
  const decide = useDecideUnplanned(businessId, storeId);
  const [mode, setMode] = useState<'approve' | 'reject' | null>(null);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const minutes = entry.unplanned.pendingMinutes;
  if (minutes === 0) return null;

  const close = (): void => {
    setMode(null);
    setError(null);
    setReason('');
  };
  const submit = async (decision: 'approve' | 'reject'): Promise<void> => {
    setError(null);
    try {
      await decide.mutateAsync({
        entry,
        body: {
          decision,
          version: entry.version,
          reason: decision === 'reject' ? reason.trim() : null,
        },
      });
      toast.success(
        t(`timeTracking:unplanned.${decision === 'approve' ? 'approved' : 'rejected'}_done`),
      );
      close();
    } catch (caught) {
      setError(timeErrorText(t, caught));
    }
  };

  return (
    <>
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={() => {
          setMode('approve');
        }}
      >
        {t('timeTracking:unplanned.approve')}
      </Button>
      <Button
        type="button"
        size="sm"
        variant="outline"
        onClick={() => {
          setMode('reject');
        }}
      >
        {t('timeTracking:unplanned.reject')}
      </Button>
      <Dialog
        open={mode !== null}
        onOpenChange={(open) => {
          if (!open) close();
        }}
      >
        <DialogContent>
          <form
            className="grid gap-4"
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              if (mode && (mode === 'approve' || reason.trim() !== '')) void submit(mode);
            }}
          >
            <DialogHeader>
              <DialogTitle>
                {mode === 'reject'
                  ? t('timeTracking:unplanned.reject')
                  : t('timeTracking:unplanned.approve')}
              </DialogTitle>
              <DialogDescription>
                {t('app:timeTracking.unplannedConfirm', {
                  name: `${entry.member.firstName} ${entry.member.lastName}`,
                  minutes: t('timeTracking:unplanned.minutes', { minutes }),
                })}
              </DialogDescription>
            </DialogHeader>
            {mode === 'reject' && (
              <div className="grid gap-2">
                <Label htmlFor="unplanned-reason">{t('timeTracking:unplanned.reasonLabel')}</Label>
                <textarea
                  id="unplanned-reason"
                  className={areaClass}
                  value={reason}
                  maxLength={500}
                  onChange={(event) => {
                    setReason(event.target.value);
                  }}
                />
              </div>
            )}
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={close}>
                {t('common:cancel')}
              </Button>
              <Button
                type="submit"
                disabled={decide.isPending || (mode === 'reject' && reason.trim() === '')}
              >
                {mode === 'reject'
                  ? t('timeTracking:unplanned.reject')
                  : t('timeTracking:unplanned.approve')}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
