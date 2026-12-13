import type { Member } from '@kvnann/gastroflow-contracts';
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
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { errorMessage } from '@/features/auth/auth-errors';
import { useLeave } from './use-member-queries';

/** Today in the browser's calendar as an ISO date, the default leaving date. */
function today(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${String(now.getFullYear())}-${month}-${day}`;
}

/** Records that a member leaves the business on a date; says what that ends, contracts included. */
export function LeaveDialog({ businessId, member }: { businessId: string; member: Member }) {
  const { t } = useTranslation(['workers', 'common', 'app']);
  const leave = useLeave(businessId, member.id);
  const [open, setOpen] = useState(false);
  const [leftOn, setLeftOn] = useState(today);
  const [error, setError] = useState<string | null>(null);

  const submit = async (): Promise<void> => {
    if (leftOn === '') {
      setError(t('app:workers.detail.leave.invalidDate'));
      return;
    }
    setError(null);
    try {
      await leave.mutateAsync(leftOn);
      toast.success(t('workers:leave.done'));
      setOpen(false);
    } catch (caught) {
      setError(errorMessage(t, caught));
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setLeftOn(today());
          setError(null);
        }
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline">{t('workers:leave.title')}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('workers:leave.title')}</DialogTitle>
          <DialogDescription>
            {member.firstName} {member.lastName}
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <div className="grid gap-2">
            <Label htmlFor="leave-date">{t('workers:leave.date')}</Label>
            <Input
              id="leave-date"
              type="date"
              value={leftOn}
              onChange={(event) => {
                setLeftOn(event.target.value);
              }}
            />
          </div>
          <p className="text-sm">{t('workers:leave.warning')}</p>
          <p className="text-sm text-muted-foreground">{t('app:workers.detail.leave.contracts')}</p>
          {error ? (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="submit" variant="destructive" disabled={leave.isPending}>
              {t('workers:leave.submit')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
