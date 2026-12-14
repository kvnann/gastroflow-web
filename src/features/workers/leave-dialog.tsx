import type { Member } from '@kvnann/gastroflow-contracts';
import { useQuery } from '@tanstack/react-query';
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
import { storeQuery } from '@/features/stores/use-store-queries';
import { useLeave } from './use-member-queries';

/** Today as an ISO date in the store's time zone: the store's day is the day that counts for a leave. */
function today(timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone,
  }).format(new Date());
}

/** Records that a member leaves the business on a date; says what that ends, contracts included. */
export function LeaveDialog({
  businessId,
  storeId,
  member,
}: {
  businessId: string;
  storeId: string;
  member: Member;
}) {
  const { t } = useTranslation(['workers', 'common', 'app']);
  const leave = useLeave(businessId, member.id);
  const { data: store } = useQuery(storeQuery(businessId, storeId));
  const [open, setOpen] = useState(false);
  // Null until the user edits: the proposal follows the store, whose day is the one that counts.
  const [chosen, setChosen] = useState<string | null>(null);
  const leftOn = chosen ?? (store ? today(store.timezone) : '');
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
          setChosen(null);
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
                setChosen(event.target.value);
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
