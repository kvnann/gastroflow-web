import { useState } from 'react';
import { useTranslation } from 'react-i18next';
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

/** Asks for an optional reason; an empty reason is sent as `null`. */
export function RejectClaimDialog({
  open,
  pending,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  pending: boolean;
  onCancel: () => void;
  onConfirm: (reason: string | null) => void;
}) {
  const { t } = useTranslation(['shifts', 'common']);
  const [reason, setReason] = useState('');
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onCancel();
      }}
    >
      <DialogContent>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            onConfirm(reason.trim() === '' ? null : reason.trim());
          }}
        >
          <DialogHeader>
            <DialogTitle>{t('shifts:claims.reject')}</DialogTitle>
          </DialogHeader>
          <div className="grid gap-2">
            <Label htmlFor="claim-reject-reason">{t('shifts:claims.reason')}</Label>
            <Input
              id="claim-reject-reason"
              value={reason}
              maxLength={200}
              onChange={(event) => {
                setReason(event.target.value);
              }}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onCancel}>
              {t('common:cancel')}
            </Button>
            <Button type="submit" variant="destructive" disabled={pending}>
              {t('shifts:claims.reject')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
